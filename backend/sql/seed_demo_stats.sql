-- ============================================================
-- 首页「06 数据」演示数据（可反复执行：只补差额，不会重复插入）
--
-- 目标：视觉素材 12,480 / 协作空间 36 / 累计下载 8,210 / AI 生成 412
--
-- 口径与 `GET /site/stats` 一致：
--   pictureCount      reviewStatus = 1 AND isDelete = 0
--   spaceCount        space.isDelete = 0
--   downloadCount     operation_log.operationType = 'download' AND status = 1
--   aiGeneratedCount  ai_generate_task.status = 2 AND isDelete = 0
--
-- 种子数据 id 段（便于清理，不与线上雪花 id 冲突）：
--   空间 7300000000000000000+
--   图片 7000000000000000000+
--   日志 7100000000000000000+
--   AI   7200000000000000000+
--
-- 图片先全部挂到种子空间下，公开图库（spaceId 为空）不受影响；
-- 需要公开图库有量时，再执行 seed_public_gallery.sql 做二次分配。
-- 如需清理（按任意顺序执行）：
--   DELETE FROM ai_generate_task WHERE id >= 7200000000000000000 AND id < 7300000000000000000;
--   DELETE FROM operation_log     WHERE id >= 7100000000000000000 AND id < 7200000000000000000;
--   DELETE FROM picture           WHERE id >= 7000000000000000000 AND id < 7100000000000000000;
--   DELETE FROM space             WHERE id >= 7300000000000000000;
-- ============================================================

DROP PROCEDURE IF EXISTS seed_demo_stats;

DELIMITER //
CREATE PROCEDURE seed_demo_stats()
BEGIN
  DECLARE created INT DEFAULT 0;
  DECLARE current INT DEFAULT 0;
  DECLARE offset INT DEFAULT 0;
  DECLARE target INT DEFAULT 0;
  DECLARE i INT DEFAULT 0;
  DECLARE sid BIGINT;
  DECLARE w INT;
  DECLARE h INT;
  DECLARE space_total INT DEFAULT 0;
  DECLARE pic_total INT DEFAULT 0;

  -- ---------------- 协作空间：补到 36 个 ----------------
  SELECT COUNT(*) INTO current FROM space WHERE isDelete = 0;
  SELECT COUNT(*) INTO offset FROM space WHERE id >= 7300000000000000000;
  SET target = 36;
  SET created = 0;
  WHILE current + created < target DO
    SET i = offset + created;
    INSERT INTO space (id, spaceName, spaceDesc, spaceLevel, spaceType, maxSize, maxCount,
                       totalSize, totalCount, userId, createTime, editTime, updateTime, isDelete)
    VALUES (
      7300000000000000000 + i,
      ELT(1 + MOD(i, 35),
          '品牌中心', '电商视觉组', '内容创意部', '产品设计', '市场传播',
          '影像工作室', '新媒体运营', '视觉研究院', '华东设计中心', '客户提案库',
          '零售设计组', '活动策划', '公关传播', '包装设计', '摄影棚',
          '短视频组', 'UI 设计', '运营中台', '出海项目', '校园招聘',
          '医疗事业部', '金融事业部', '汽车事业部', '游戏美术', '建筑可视化',
          '室内设计', '时尚编辑部', '餐饮品牌', '文旅项目', '体育营销',
          '法律合规', '人力品牌', '财务共享', '供应链', '创新实验室'),
      '团队共用的视觉资产、提案与交付素材。',
      MOD(i, 3),
      MOD(i, 2),
      CAST(ELT(1 + MOD(i, 3), 104857600, 1073741824, 10737418240) AS UNSIGNED),
      CAST(ELT(1 + MOD(i, 3), 100, 1000, 10000) AS UNSIGNED),
      0, 0,
      1 + MOD(i, 4),
      DATE_SUB(NOW(), INTERVAL (i * 9 + 3) DAY),
      DATE_SUB(NOW(), INTERVAL (i * 9 + 3) DAY),
      DATE_SUB(NOW(), INTERVAL (i * 9 + 3) DAY),
      0
    );
    SET created = created + 1;
  END WHILE;

  SELECT COUNT(*) INTO space_total FROM space
  WHERE id >= 7300000000000000000 AND isDelete = 0;
  SET space_total = GREATEST(space_total, 1);

  -- ---------------- 视觉素材：补到 12,480 张 ----------------
  SELECT COUNT(*) INTO current FROM picture WHERE reviewStatus = 1 AND isDelete = 0;
  SELECT COUNT(*) INTO offset FROM picture WHERE id >= 7000000000000000000 AND id < 7100000000000000000;
  SET target = 12480;
  SET created = 0;
  WHILE current + created < target DO
    SET i = offset + created;
    SET sid = 7300000000000000000 + MOD(i, space_total);
    SET w = ELT(1 + MOD(i, 6), 1200, 1440, 1920, 1080, 900, 1600);
    SET h = ELT(1 + MOD(i, 6), 800, 1080, 1080, 1350, 1200, 1000);
    INSERT INTO picture (id, url, name, introduction, category, tags,
                         picSize, picWidth, picHeight, picScale, picFormat, userId, thumbnailUrl,
                         dominantColor, dominantColorHex, source, reviewStatus, reviewerId, reviewTime,
                         createTime, editTime, updateTime, isDelete, spaceId)
    VALUES (
      7000000000000000000 + i,
      CONCAT('https://richardgu.xyz/visual-assets/media/va-', LPAD(1 + MOD(i, 134), 3, '0'), '.jpg'),
      CONCAT(ELT(1 + MOD(i, 16),
                 '黄昏天台', '雨后街角', '霓虹招牌', '山脊公路', '旧书店', '玻璃幕墙',
                 '海边公路', '城市夜航', '极简几何', '清晨咖啡馆', '雪岭云海', '废弃车站',
                 '沙漠公路', '森林晨雾', '工业厂房', '屋顶泳池'),
             ' · ',
             ELT(1 + MOD(i, 6), '暖调', '青柠', '冷灰', '夜色', '胶片', '高反差'),
             ' ', LPAD(1 + MOD(i, 24), 2, '0')),
      '演示素材：适合品牌、内容与电商团队的日常取用。',
      ELT(1 + MOD(i, 5), '模板', '电商', '表情包', '素材', '海报'),
      ELT(1 + MOD(i, 6),
          '["热门","高清"]', '["热门","背景"]', '["生活","创意"]',
          '["电商","海报"]', '["艺术","胶片"]', '["建筑","夜景"]'),
      90000 + MOD(i * 7919, 760000),
      w, h, w / h, 'jpg',
      1 + MOD(i, 4),
      CONCAT('https://richardgu.xyz/visual-assets/media/va-', LPAD(1 + MOD(i, 134), 3, '0'), '.jpg'),
      ELT(1 + MOD(i, 8),
          '暖金黄色', '暮色蓝灰', '青灰色', '天蓝色',
          '复古黄褐色', '冷灰蓝色', '浅灰白色', '炭黑色'),
      ELT(1 + MOD(i, 8),
          '#E1B06C', '#304252', '#5A6B72', '#79ABD2',
          '#A99C71', '#8998A7', '#E7E8E9', '#24272D'),
      'upload', 1, 3,
      DATE_SUB(NOW(), INTERVAL (i * 37 + 5) MINUTE),
      DATE_SUB(NOW(), INTERVAL (i * 37 + 5) MINUTE),
      DATE_SUB(NOW(), INTERVAL (i * 37 + 5) MINUTE),
      DATE_SUB(NOW(), INTERVAL (i * 37 + 5) MINUTE),
      0, sid
    );
    SET created = created + 1;
  END WHILE;

  SELECT COUNT(*) INTO pic_total FROM picture
  WHERE id >= 7000000000000000000 AND id < 7100000000000000000;
  SET pic_total = GREATEST(pic_total, 1);

  -- 空间用量与挂载的图片数量对齐，避免空间页显示 0
  UPDATE space s
  LEFT JOIN (
    SELECT spaceId, COUNT(*) AS c, SUM(picSize) AS sz
    FROM picture
    WHERE spaceId IS NOT NULL AND isDelete = 0
    GROUP BY spaceId
  ) p ON p.spaceId = s.id
  SET s.totalCount = IFNULL(p.c, 0),
      s.totalSize = IFNULL(p.sz, 0)
  WHERE s.id >= 7300000000000000000;

  -- ---------------- 累计下载：补到 8,210 次 ----------------
  SELECT COUNT(*) INTO current FROM operation_log
  WHERE operationType = 'download' AND status = 1;
  SELECT COUNT(*) INTO offset FROM operation_log
  WHERE id >= 7100000000000000000 AND id < 7200000000000000000;
  SET target = 8210;
  SET created = 0;
  WHILE current + created < target DO
    SET i = offset + created;
    INSERT INTO operation_log (id, userId, userName, operationType, targetType, targetId, targetName,
                               spaceId, ipAddress, operationDetail, status, operationTime, createTime)
    VALUES (
      7100000000000000000 + i,
      1 + MOD(i, 4),
      ELT(1 + MOD(i, 4), 'Demo 用户', '团队成员', '管理员', '已封禁用户'),
      'download', 'picture',
      7000000000000000000 + MOD(i, pic_total),
      '素材下载', NULL,
      CONCAT('10.24.', MOD(i, 60), '.', MOD(i * 7, 250)),
      NULL, 1,
      DATE_SUB(NOW(), INTERVAL (i * 53) MINUTE),
      DATE_SUB(NOW(), INTERVAL (i * 53) MINUTE)
    );
    SET created = created + 1;
  END WHILE;

  -- ---------------- AI 生成：补到 412 次 ----------------
  SELECT COUNT(*) INTO current FROM ai_generate_task WHERE status = 2 AND isDelete = 0;
  SELECT COUNT(*) INTO offset FROM ai_generate_task
  WHERE id >= 7200000000000000000 AND id < 7300000000000000000;
  SET target = 412;
  SET created = 0;
  WHILE current + created < target DO
    SET i = offset + created;
    INSERT INTO ai_generate_task (id, userId, originalPrompt, optimizedPrompt, modelParams, status,
                                  imageUrl, pictureId, costTime, createTime, updateTime, isDelete)
    VALUES (
      7200000000000000000 + i,
      1 + MOD(i, 4),
      ELT(1 + MOD(i, 12),
          '黄昏下的混凝土美术馆，长焦，胶片颗粒',
          '雪后松林与晨雾，冷色调，广角',
          '霓虹招牌下的雨夜街道，电影感光线',
          '海边公路的日落，暖色高光，低饱和',
          '极简几何建筑，正午硬光，留白构图',
          '旧书店的午后，尘埃光束，35mm 胶片',
          '城市夜航俯瞰，长曝光，青橙色对比',
          '沙漠公路尽头的越野车，热浪，长焦压缩',
          '玻璃幕墙反射的云层，冷蓝，高反差',
          '咖啡馆窗边的静物，浅景深，柔光',
          '工业厂房内的机械细节，暗调，侧光',
          '雪山脚下的湖泊，倒影，清透空气感'),
      CONCAT(ELT(1 + MOD(i, 12),
                 '黄昏下的混凝土美术馆，长焦，胶片颗粒',
                 '雪后松林与晨雾，冷色调，广角',
                 '霓虹招牌下的雨夜街道，电影感光线',
                 '海边公路的日落，暖色高光，低饱和',
                 '极简几何建筑，正午硬光，留白构图',
                 '旧书店的午后，尘埃光束，35mm 胶片',
                 '城市夜航俯瞰，长曝光，青橙色对比',
                 '沙漠公路尽头的越野车，热浪，长焦压缩',
                 '玻璃幕墙反射的云层，冷蓝，高反差',
                 '咖啡馆窗边的静物，浅景深，柔光',
                 '工业厂房内的机械细节，暗调，侧光',
                 '雪山脚下的湖泊，倒影，清透空气感'),
             '，电影级光线，超清细节'),
      '{"width":1024,"height":1024}',
      2,
      CONCAT('https://richardgu.xyz/visual-assets/media/va-', LPAD(1 + MOD(i, 134), 3, '0'), '.jpg'),
      7000000000000000000 + MOD(i, pic_total),
      28000 + MOD(i * 997, 32000),
      DATE_SUB(NOW(), INTERVAL (i * 97) MINUTE),
      DATE_SUB(NOW(), INTERVAL (i * 97) MINUTE),
      0
    );
    SET created = created + 1;
  END WHILE;
END //
DELIMITER ;

CALL seed_demo_stats();
DROP PROCEDURE seed_demo_stats;
