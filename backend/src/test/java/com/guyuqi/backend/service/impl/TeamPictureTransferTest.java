package com.guyuqi.backend.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.extension.spring.MybatisSqlSessionFactoryBean;
import com.guyuqi.backend.config.CosClientConfig;
import com.guyuqi.backend.controller.CurationController;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.manager.auth.SpaceUserAuthManager;
import com.guyuqi.backend.manager.upload.FilePictureUpload;
import com.guyuqi.backend.manager.upload.UrlPictureUpload;
import com.guyuqi.backend.mapper.PictureMapper;
import com.guyuqi.backend.model.dto.file.UploadPictureResult;
import com.guyuqi.backend.model.dto.picture.PictureTransferRequest;
import com.guyuqi.backend.model.dto.picture.PictureTransferReviewRequest;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.*;
import org.apache.ibatis.session.SqlSessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mybatis.spring.annotation.MapperScan;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringJUnitConfig(TeamPictureTransferTest.Config.class)
@MockitoBean(types = {LogService.class, CurationService.class, CreditService.class, AiService.class,
        CosClientConfig.class, CosManager.class, FilePictureUpload.class, RedissonClient.class})
class TeamPictureTransferTest {
    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    @MapperScan(basePackageClasses = PictureMapper.class)
    @Import({PictureTransferServiceImpl.class, PictureServiceImpl.class, SpaceServiceImpl.class,
            SpaceUserServiceImpl.class, SpaceUserAuthManager.class, CurationController.class})
    static class Config {
        @Bean DataSource dataSource() {
            return new DriverManagerDataSource("jdbc:h2:mem:teamPictures;MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        }

        @Bean SqlSessionFactory sqlSessionFactory(DataSource source) throws Exception {
            var config = new MybatisConfiguration();
            config.setMapUnderscoreToCamelCase(false);
            var factory = new MybatisSqlSessionFactoryBean();
            factory.setDataSource(source);
            factory.setConfiguration(config);
            return factory.getObject();
        }

        @Bean DataSourceTransactionManager transactionManager(DataSource source) {
            return new DataSourceTransactionManager(source);
        }

        @Bean TransactionTemplate transactionTemplate(DataSourceTransactionManager manager) {
            return new TransactionTemplate(manager);
        }
    }

    @Autowired PictureTransferService transfers;
    @Autowired CurationController curation;
    @Autowired DataSource source;
    @MockitoBean UserService users;
    @MockitoBean UrlPictureUpload upload;
    private final User user = new User();
    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private JdbcTemplate db;

    @BeforeEach
    void setUp() {
        user.setId(3L);
        when(users.getLoginUser(request)).thenReturn(user);
        db = new JdbcTemplate(source);
        db.execute("DROP ALL OBJECTS");
        db.execute("""
                CREATE TABLE space(id BIGINT PRIMARY KEY, userId BIGINT, spaceType INT, spaceName VARCHAR,
                    spaceDesc VARCHAR, spaceLevel INT, maxCount BIGINT DEFAULT 10, maxSize BIGINT DEFAULT 100,
                    totalCount BIGINT, totalSize BIGINT, createTime TIMESTAMP, editTime TIMESTAMP,
                    updateTime TIMESTAMP, isDelete INT DEFAULT 0);
                CREATE TABLE space_user(id BIGINT PRIMARY KEY, userId BIGINT, spaceId BIGINT,
                    spaceRole VARCHAR, createTime TIMESTAMP, updateTime TIMESTAMP);
                CREATE TABLE picture(id BIGINT PRIMARY KEY, spaceId BIGINT, userId BIGINT, picSize BIGINT,
                    url VARCHAR, name VARCHAR, introduction VARCHAR, category VARCHAR, tags VARCHAR,
                    picWidth INT, picHeight INT, picScale DOUBLE, picFormat VARCHAR, thumbnailUrl VARCHAR,
                    ocrResult VARCHAR, dominantColor VARCHAR, dominantColorHex VARCHAR, colorInfo VARCHAR,
                    aiAnalysis VARCHAR, source VARCHAR, reviewStatus INT, reviewMessage VARCHAR,
                    reviewerId BIGINT, reviewTime TIMESTAMP, createTime TIMESTAMP, editTime TIMESTAMP,
                    updateTime TIMESTAMP, isDelete INT DEFAULT 0);
                CREATE TABLE picture_transfer(id BIGINT PRIMARY KEY, pictureId BIGINT, sourceSpaceId BIGINT,
                    targetSpaceId BIGINT, userId BIGINT, userName VARCHAR, transferType VARCHAR, reason VARCHAR,
                    reviewStatus INT, reviewMessage VARCHAR, reviewerId BIGINT, reviewTime TIMESTAMP,
                    status INT, createTime TIMESTAMP, updateTime TIMESTAMP, editTime TIMESTAMP, isDelete INT DEFAULT 0);
                INSERT INTO space(id,userId,spaceType,totalCount,totalSize) VALUES
                    (10,3,0,1,20),(20,9,1,2,50),(30,9,1,0,0),(40,9,1,0,0);
                INSERT INTO space_user(id,userId,spaceId,spaceRole) VALUES (1,3,20,'editor'),(2,3,30,'viewer');
                INSERT INTO picture(id,spaceId,userId,picSize,url,name,reviewStatus) VALUES
                    (1,10,3,20,'private.jpg','个人图',0),(2,NULL,8,12,'public.jpg','公共图',1);
                """);
    }

    private Long move(Long target) {
        var input = new PictureTransferRequest();
        input.setPictureId(1L);
        input.setTargetSpaceId(target);
        return transfers.transferPicture(input, user);
    }

    private long number(String sql) {
        return db.queryForObject(sql, Long.class);
    }

    @Test
    void editorCollectsAnApprovedPublicCopyWithoutMovingTheOriginal() {
        var result = new UploadPictureResult();
        result.setUrl("team-copy.jpg");
        result.setPicSize(12L);
        when(upload.uploadPicture("public.jpg", "space/20", "3", 3L)).thenReturn(result);
        assertEquals("20", curation.collect(2L, 20L, request).getData());
        assertEquals(1, number("SELECT COUNT(*) FROM picture WHERE id=2 AND spaceId IS NULL AND userId=8"));
        assertEquals(1, number("SELECT COUNT(*) FROM picture WHERE id<>2 AND spaceId=20 AND userId=3"));
        assertEquals(62, number("SELECT totalSize FROM space WHERE id=20"));
        assertEquals(0, transfers.count());
    }

    @Test
    void editorMovesOwnPrivatePictureImmediatelyAndOnlyOnce() {
        var record = transfers.getById(move(20L));
        assertEquals(1, record.getReviewStatus());
        assertEquals(1, record.getStatus());
        assertNull(record.getReviewerId());
        assertEquals(20, number("SELECT spaceId FROM picture WHERE id=1"));
        assertEquals(0, number("SELECT reviewStatus FROM picture WHERE id=1"));
        assertEquals(0, number("SELECT totalCount FROM space WHERE id=10"));
        assertEquals(0, number("SELECT totalSize FROM space WHERE id=10"));
        assertEquals(3, number("SELECT totalCount FROM space WHERE id=20"));
        assertEquals(70, number("SELECT totalSize FROM space WHERE id=20"));
        assertThrows(BusinessException.class, () -> move(20L));
        assertEquals(1, transfers.count());
    }

    @ParameterizedTest
    @ValueSource(longs = {30, 40})
    void readOnlyAndUnjoinedTeamsCannotReceiveEitherOperation(long target) {
        assertThrows(BusinessException.class, () -> curation.collect(2L, target, request));
        verifyNoInteractions(upload);
        var error = assertThrows(BusinessException.class, () -> move(target));
        assertEquals(ErrorCode.NO_AUTH_ERROR.getCode(), error.getCode());
        assertEquals(10, number("SELECT spaceId FROM picture WHERE id=1"));
        assertEquals(0, transfers.count());
    }

    @Test
    void fullTargetLeavesSourceAndRecordsIntact() {
        db.update("UPDATE space SET maxSize=69 WHERE id=20");
        assertThrows(BusinessException.class, () -> move(20L));
        assertEquals(10, number("SELECT spaceId FROM picture WHERE id=1"));
        assertEquals(0, transfers.count());
    }

    @Test
    void publishingStillRequiresReviewAndDoesNotMoveTwice() {
        var record = transfers.getById(move(null));
        assertEquals(0, record.getReviewStatus());
        assertEquals(0, record.getStatus());
        assertEquals(10, number("SELECT spaceId FROM picture WHERE id=1"));
        assertThrows(BusinessException.class, () -> move(20L));
        var review = new PictureTransferReviewRequest();
        review.setTransferId(record.getId());
        review.setReviewStatus(1);
        when(users.isAdmin(user)).thenReturn(true);
        assertTrue(transfers.reviewTransfer(review, user));
        assertEquals(1, number("SELECT COUNT(*) FROM picture WHERE id=1 AND spaceId IS NULL"));
        assertThrows(BusinessException.class, () -> transfers.reviewTransfer(review, user));
        assertEquals(0, number("SELECT totalCount FROM space WHERE id=10"));
    }

    @Test
    void otherPeoplesPicturesStillRequireReview() {
        db.update("UPDATE picture SET userId=9 WHERE id=1");
        assertEquals(0, transfers.getById(move(20L)).getReviewStatus());
        assertEquals(10, number("SELECT spaceId FROM picture WHERE id=1"));
    }

    @Test
    void teamSourceStillNeedsReviewAndLateQuotaFailureRollsBackTheEntireMove() {
        db.update("UPDATE space SET spaceType=1 WHERE id=10");
        db.update("INSERT INTO space_user(id,userId,spaceId,spaceRole) VALUES (3,3,10,'admin')");
        Long id = move(20L);
        assertEquals(0, transfers.getById(id).getReviewStatus());
        db.update("UPDATE space SET maxCount=totalCount WHERE id=20");
        var review = new PictureTransferReviewRequest();
        review.setTransferId(id);
        review.setReviewStatus(1);
        var targetOwner = new User();
        targetOwner.setId(9L);
        assertThrows(BusinessException.class, () -> transfers.reviewTransfer(review, targetOwner));
        assertEquals(0, transfers.getById(id).getReviewStatus());
        assertEquals(10, number("SELECT spaceId FROM picture WHERE id=1"));
        assertEquals(20, number("SELECT totalSize FROM space WHERE id=10"));
        assertEquals(2, number("SELECT totalCount FROM space WHERE id=20"));
    }

    @Test
    void collectionRejectsNonPublicAndUnapprovedPictures() {
        db.update("UPDATE picture SET reviewStatus=0 WHERE id=2");
        assertThrows(BusinessException.class, () -> curation.collect(2L, 20L, request));
        db.update("UPDATE picture SET reviewStatus=1 WHERE id=1");
        assertThrows(BusinessException.class, () -> curation.collect(1L, 20L, request));
        verifyNoInteractions(upload);
    }
}
