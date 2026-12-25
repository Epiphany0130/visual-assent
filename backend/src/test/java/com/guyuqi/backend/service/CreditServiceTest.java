package com.guyuqi.backend.service;

import com.guyuqi.backend.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

class CreditServiceTest {
    private DataSourceTransactionManager transactions;
    private JdbcTemplate jdbc;
    private CreditService credits;

    @BeforeEach
    void setUp() {
        var dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        new ResourceDatabasePopulator(new FileSystemResource("sql/create_table_credit.sql")).execute(dataSource);
        transactions = new DataSourceTransactionManager(dataSource);
        jdbc = new JdbcTemplate(dataSource);
        credits = at("2026-12-15T00:00:00Z");
    }

    @Test
    void reservesBeforeWorkAndRefundsOnlyOnce() {
        String edit = credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        assertEquals(0, credits.overview(7L).available());
        assertThrows(BusinessException.class, () -> credits.reserve(7L, CreditService.Action.GENERATE));
        credits.finish(edit, false);
        credits.finish(edit, false);
        assertEquals(20, credits.overview(7L).available());
        assertEquals(60, credits.overview(8L).available());
    }

    @Test
    void spendingUsesGiftFirstAndPurchasesCarryAcrossMonths() {
        credits.addPurchase(7L, 100, "mail-order-7", 1L);
        credits.addPurchase(7L, 100, "mail-order-7", 1L);
        String first = credits.reserve(7L, CreditService.Action.GENERATE);
        credits.finish(first, true);
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EXPAND);
        String second = credits.reserve(7L, CreditService.Action.EDIT);
        assertEquals(80, credits.overview(7L).purchased());
        var nextMonth = at("2026-12-31T16:00:00Z");
        nextMonth.finish(second, false);
        assertEquals(60, nextMonth.overview(7L).gift());
        assertEquals(100, nextMonth.overview(7L).purchased());
    }

    @Test
    void failedOperationRefundsAndInsufficientBalanceDoesNotCallProvider() {
        assertThrows(IllegalStateException.class, () -> credits.charge(7L, CreditService.Action.EXPAND, () -> {
            throw new IllegalStateException("provider failed");
        }));
        assertEquals(60, credits.overview(7L).available());
        credits.charge(7L, CreditService.Action.EDIT, () -> "image");
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        assertThrows(BusinessException.class, () -> credits.charge(7L, CreditService.Action.PROMPT, () -> {
            fail("provider must not be called");
            return null;
        }));
    }

    @Test
    void skippingAnUnaffordableAnalysisDoesNotRollBackTheCaller() {
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            assertThrows(BusinessException.class, () -> credits.reserve(7L, CreditService.Action.IMAGE_ANALYSIS));
            assertFalse(status.isRollbackOnly());
        });
    }

    @Test
    void abandonedReservationsAreRefundedOnceAndLinkedTasksFail() {
        jdbc.execute("CREATE TABLE ai_generate_task (id BIGINT PRIMARY KEY, status INT, errorMsg VARCHAR(100))");
        jdbc.update("INSERT INTO ai_generate_task VALUES (32, 1, NULL)");
        String reservation = credits.reserve(7L, CreditService.Action.GENERATE);
        credits.linkTask(reservation, 32L);
        var later = at("2026-12-15T02:00:00Z");
        assertEquals(60, later.overview(7L).available());
        assertFalse(later.finish(reservation, true));
        assertEquals(60, later.overview(7L).available());
        assertEquals(3, jdbc.queryForObject("SELECT status FROM ai_generate_task WHERE id = 32", Integer.class));
    }

    @Test
    void simultaneousRequestsCannotOverspend() throws Exception {
        credits.reserve(7L, CreditService.Action.EDIT);
        credits.reserve(7L, CreditService.Action.EDIT);
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Boolean> reserve = () -> {
                start.await();
                try {
                    credits.reserve(7L, CreditService.Action.EDIT);
                    return true;
                } catch (BusinessException insufficient) {
                    assertEquals(40200, insufficient.getCode());
                    return false;
                }
            };
            var first = executor.submit(reserve);
            var second = executor.submit(reserve);
            start.countDown();
            assertNotEquals(first.get(5, TimeUnit.SECONDS), second.get(5, TimeUnit.SECONDS));
        }
        assertEquals(0, credits.overview(7L).available());
    }

    @Test
    void upgradesExistingPurchasedCreditsAndPendingRefundsOnlyOnce() {
        jdbc.update("INSERT INTO credit_account VALUES (7, '2026-12', 10, 47, 1)");
        jdbc.update("""
                INSERT INTO credit_entry (id, user_id, action, state, gift_month, gift_points, purchased_points)
                VALUES ('legacy-hold', 7, 'EDIT', 'PENDING', '2026-12', 0, 3)
                """);
        assertTrue(credits.finish("legacy-hold", false));
        assertEquals(50, credits.overview(7L).gift());
        assertEquals(500, credits.overview(7L).purchased());
        assertEquals(550, credits.overview(7L).available());
    }

    @Test
    void reportsThePublishedImagePrices() {
        var prices = credits.overview(7L).prices();
        assertEquals(10, prices.stream().filter(p -> p.action() == CreditService.Action.GENERATE).findFirst().orElseThrow().points());
        assertEquals(10, prices.stream().filter(p -> p.action() == CreditService.Action.EXPAND).findFirst().orElseThrow().points());
        assertEquals(20, prices.stream().filter(p -> p.action() == CreditService.Action.EDIT).findFirst().orElseThrow().points());
    }

    private CreditService at(String instant) {
        return new CreditService(jdbc, transactions, Clock.fixed(Instant.parse(instant), ZoneOffset.UTC));
    }
}
