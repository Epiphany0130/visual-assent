package com.guyuqi.backend.service;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;

@Service
public class CreditService {
    private static final int MONTHLY_GIFT = 60;
    private static final int PREVIOUS_MONTHLY_GIFT = 20;
    private static final int PURCHASED_CONVERSION = 10;
    private static final int PRICING_VERSION = 2;
    private static final Duration HOLD_DURATION = Duration.ofHours(1);
    private static final ZoneId PLAN_ZONE = ZoneId.of("Asia/Shanghai");

    public enum Action {
        GENERATE("生图", 30), EDIT("整图编辑", 100), EXPAND("扩图", 30),
        PROMPT("提示词优化", 1), CURATION("AI 策展", 3), IMAGE_SEARCH("以图搜图", 2),
        IMAGE_ANALYSIS("上传分析、标签与 OCR", 1);

        private final String label;
        private final int points;

        Action(String label, int points) {
            this.label = label;
            this.points = points;
        }
    }

    public record Price(Action action, String label, int points) {}
    public record Entry(String action, String state, int points, Instant createdAt) {}
    public record Overview(String userId, int available, int gift, int purchased, int monthlyGift,
                           String giftExpiresAt, List<Price> prices, List<Entry> history) {}
    private record Wallet(String month, int gift, int purchased, int pricingVersion) {}
    private record Reservation(String id, long userId, String month, int gift, int purchased, Long taskId) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final Clock clock;

    @Autowired
    public CreditService(JdbcTemplate jdbc, PlatformTransactionManager transactions) {
        this(jdbc, transactions, Clock.systemUTC());
    }

    CreditService(JdbcTemplate jdbc, PlatformTransactionManager transactions, Clock clock) {
        this.jdbc = jdbc;
        this.transactions = new TransactionTemplate(transactions);
        this.clock = clock;
    }

    public Overview overview(long userId) {
        return transactions.execute(status -> {
            Wallet wallet = lockWallet(userId);
            var history = jdbc.query("""
                    SELECT action, state, gift_points, purchased_points, created_at
                    FROM credit_entry WHERE user_id = ?
                    ORDER BY created_at DESC, id DESC LIMIT 30
                    """, (row, index) -> new Entry(row.getString("action"), row.getString("state"),
                    row.getInt("gift_points") + row.getInt("purchased_points"),
                    row.getTimestamp("created_at").toInstant()), userId);
            var prices = Arrays.stream(Action.values())
                    .map(action -> new Price(action, action.label, action.points)).toList();
            String expiresAt = YearMonth.parse(wallet.month()).plusMonths(1).atDay(1)
                    .atStartOfDay(PLAN_ZONE).toOffsetDateTime().toString();
            return new Overview(Long.toString(userId), Math.addExact(wallet.gift(), wallet.purchased()),
                    wallet.gift(), wallet.purchased(), MONTHLY_GIFT, expiresAt, prices, history);
        });
    }

    public String reserve(long userId, Action action) {
        String reservation = transactions.execute(status -> {
            Wallet wallet = lockWallet(userId);
            int gift = Math.min(wallet.gift(), action.points);
            int purchased = action.points - gift;
            if (wallet.purchased() < purchased) {
                return null;
            }
            jdbc.update("""
                    UPDATE credit_account SET gift_balance = gift_balance - ?,
                        purchased_balance = purchased_balance - ? WHERE user_id = ?
                    """, gift, purchased, userId);
            String id = UUID.randomUUID().toString();
            jdbc.update("""
                    INSERT INTO credit_entry
                        (id, user_id, action, state, gift_month, gift_points, purchased_points, expires_at)
                    VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?)
                    """, id, userId, action.name(), wallet.month(), gift, purchased,
                    Timestamp.from(clock.instant().plus(HOLD_DURATION)));
            return id;
        });
        if (reservation == null) {
            throw new BusinessException(ErrorCode.INSUFFICIENT_CREDITS, "积分不足，请前往积分与充值页面");
        }
        return reservation;
    }

    public void linkTask(String id, long taskId) {
        jdbc.update("UPDATE credit_entry SET task_id = ? WHERE id = ?", taskId, id);
    }

    public boolean recoverTask(long userId, long taskId) {
        var overdue = jdbc.query("""
                SELECT id FROM credit_entry
                WHERE task_id = ? AND user_id = ? AND state = 'PENDING' AND expires_at <= ?
                """, (row, index) -> row.getString("id"), taskId, userId, Timestamp.from(clock.instant()));
        if (overdue.isEmpty()) {
            return false;
        }
        transactions.executeWithoutResult(status -> lockWallet(userId));
        return true;
    }

    public boolean finish(String id, boolean success) {
        return Boolean.TRUE.equals(transactions.execute(status -> {
            long userId = jdbc.queryForObject("SELECT user_id FROM credit_entry WHERE id = ?", Long.class, id);
            Wallet wallet = lockWallet(userId);
            Reservation entry = jdbc.queryForObject("""
                    SELECT id, user_id, gift_month, gift_points, purchased_points, task_id
                    FROM credit_entry WHERE id = ? FOR UPDATE
                    """, (row, index) -> readReservation(row), id);
            int changed = jdbc.update("""
                    UPDATE credit_entry SET state = ? WHERE id = ? AND state = 'PENDING'
                    """, success ? "SPENT" : "REFUNDED", id);
            if (changed == 1 && !success) {
                refund(wallet, entry);
            }
            return changed == 1;
        }));
    }

    private Wallet refund(Wallet wallet, Reservation entry) {
        int gift = wallet.month().equals(entry.month()) ? entry.gift() : 0;
        jdbc.update("""
                UPDATE credit_account SET gift_balance = gift_balance + ?,
                    purchased_balance = purchased_balance + ? WHERE user_id = ?
                """, gift, entry.purchased(), entry.userId());
        return new Wallet(wallet.month(), wallet.gift() + gift, wallet.purchased() + entry.purchased(), wallet.pricingVersion());
    }

    private Reservation readReservation(ResultSet row) throws SQLException {
        return new Reservation(row.getString("id"), row.getLong("user_id"), row.getString("gift_month"),
                row.getInt("gift_points"), row.getInt("purchased_points"), row.getObject("task_id", Long.class));
    }

    public <T> T charge(long userId, Action action, Supplier<T> operation) {
        return charge(userId, action, operation, result -> true);
    }

    public <T> T charge(long userId, Action action, Supplier<T> operation, Predicate<T> succeeded) {
        String id = reserve(userId, action);
        boolean success = false;
        try {
            T result = operation.get();
            success = succeeded.test(result);
            return result;
        } finally {
            if (!finish(id, success) && success) {
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "操作超时，积分已退回，请重试");
            }
        }
    }

    public void addPurchase(long userId, int points, String reference, long operatorId) {
        try {
            transactions.executeWithoutResult(status -> {
                Wallet wallet = lockWallet(userId);
                jdbc.update("""
                        INSERT INTO credit_entry
                            (id, user_id, action, state, gift_month, purchased_points, reference, operator_id)
                        VALUES (?, ?, 'RECHARGE', 'CREDITED', ?, ?, ?, ?)
                        """, UUID.randomUUID().toString(), userId, wallet.month(), points, reference, operatorId);
                Long held = jdbc.queryForObject("""
                        SELECT COALESCE(SUM(purchased_points), 0) FROM credit_entry
                        WHERE user_id = ? AND state = 'PENDING'
                        """, Long.class, userId);
                if (points + (long) wallet.purchased() + held > Integer.MAX_VALUE - MONTHLY_GIFT) {
                    throw new BusinessException(ErrorCode.PARAMS_ERROR, "积分余额超过上限");
                }
                jdbc.update("UPDATE credit_account SET purchased_balance = purchased_balance + ? WHERE user_id = ?",
                        points, userId);
            });
        } catch (DuplicateKeyException duplicate) {
            Integer matching = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM credit_entry
                    WHERE reference = ? AND user_id = ? AND purchased_points = ? AND action = 'RECHARGE'
                    """, Integer.class, reference, userId, points);
            if (matching == null || matching != 1) {
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "充值凭证编号已被使用");
            }
        }
    }

    private Wallet lockWallet(long userId) {
        String month = YearMonth.now(clock.withZone(PLAN_ZONE)).toString();
        jdbc.update("""
                INSERT INTO credit_account (user_id, gift_month, gift_balance, pricing_version)
                VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE user_id = user_id
                """, userId, month, MONTHLY_GIFT, PRICING_VERSION);
        Wallet wallet = jdbc.queryForObject("""
                SELECT gift_month, gift_balance, purchased_balance, pricing_version FROM credit_account
                WHERE user_id = ? FOR UPDATE
                """, (row, index) -> new Wallet(row.getString("gift_month"),
                row.getInt("gift_balance"), row.getInt("purchased_balance"), row.getInt("pricing_version")), userId);
        if (wallet.pricingVersion() < PRICING_VERSION) {
            wallet = upgradePricing(userId, wallet, month);
        }
        if (wallet.month().compareTo(month) < 0) {
            jdbc.update("UPDATE credit_account SET gift_month = ?, gift_balance = ? WHERE user_id = ?",
                    month, MONTHLY_GIFT, userId);
            wallet = new Wallet(month, MONTHLY_GIFT, wallet.purchased(), wallet.pricingVersion());
        }
        var overdue = jdbc.query("""
                SELECT id, user_id, gift_month, gift_points, purchased_points, task_id
                FROM credit_entry WHERE user_id = ? AND state = 'PENDING' AND expires_at <= ?
                """, (row, index) -> readReservation(row), userId, Timestamp.from(clock.instant()));
        for (Reservation entry : overdue) {
            int changed = jdbc.update("""
                    UPDATE credit_entry SET state = 'REFUNDED' WHERE id = ? AND state = 'PENDING'
                    """, entry.id());
            if (changed != 1) {
                continue;
            }
            wallet = refund(wallet, entry);
            if (entry.taskId() != null) {
                jdbc.update("""
                        UPDATE ai_generate_task SET status = 3, errorMsg = ?
                        WHERE id = ? AND status IN (0, 1)
                        """, "图片任务超时，积分已退回", entry.taskId());
            }
        }
        return wallet;
    }

    private Wallet upgradePricing(long userId, Wallet wallet, String month) {
        int gift = wallet.gift() + (wallet.month().equals(month) ? MONTHLY_GIFT - PREVIOUS_MONTHLY_GIFT : 0);
        int purchased = Math.multiplyExact(wallet.purchased(), PURCHASED_CONVERSION);
        jdbc.update("""
                UPDATE credit_entry SET purchased_points = purchased_points * ?
                WHERE user_id = ? AND state = 'PENDING'
                """, PURCHASED_CONVERSION, userId);
        jdbc.update("""
                UPDATE credit_account SET gift_balance = ?, purchased_balance = ?, pricing_version = ?
                WHERE user_id = ?
                """, gift, purchased, PRICING_VERSION, userId);
        return new Wallet(wallet.month(), gift, purchased, PRICING_VERSION);
    }

}
