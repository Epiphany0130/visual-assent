-- ============================================================
-- 公共图库补齐脚本（依赖 seed_demo_stats.sql 先跑完）
--
-- 目标：
--   1. 种子素材绝大部分放进公共图库（spaceId 置空），公开图库有近万张；
--      每个种子空间保留 70 张，空间页仍有内容。
--   2. 种子素材统一改用 9 个预设标签（热门/搞笑/生活/高清/艺术/校园/背景/简历/创意），
--      两个一组均匀分布且不重复，保证每个标签都能筛选出大量结果。
--
-- 说明：分配全部基于 CRC32(id) 打散，避免和分类（id % 5）、
--       空间（id % 35）产生相关性，否则会出现“某个分类/空间全空”的偏斜。
--
-- 可重复执行：结果幂等。
-- 标签与名称最终以 seed_image_tags.sql 为准（按图片内容重打，并修复 va-121~134 失效地址）。
-- 清理方式与 seed_demo_stats.sql 相同（id 段 7.0e18 ~ 7.3e18）。
-- ============================================================

-- 1) 先全部回到公共图库，再按打散后的序号分回每个空间 70 张
UPDATE picture p
JOIN (
  SELECT id, ROW_NUMBER() OVER (ORDER BY CRC32(id), id) - 1 AS rn
  FROM picture
  WHERE id >= 7000000000000000000 AND id < 7100000000000000000
) t ON t.id = p.id
SET p.spaceId = IF(t.rn < 35 * 70,
                   7300000000000000000 + MOD(t.rn, 35),
                   NULL)
WHERE p.id >= 7000000000000000000
  AND p.id < 7100000000000000000;

-- 2) 重打标签：9 个预设标签两两组合，均衡且不重复
UPDATE picture
SET tags = CONCAT(
  '["',
  ELT(1 + MOD(id, 9), '热门', '搞笑', '生活', '高清', '艺术', '校园', '背景', '简历', '创意'),
  '","',
  -- 偏移量取 1~8，保证第二个标签一定不等于第一个
  ELT(1 + MOD(id + 1 + MOD(FLOOR(id / 9), 8), 9),
      '热门', '搞笑', '生活', '高清', '艺术', '校园', '背景', '简历', '创意'),
  '"]'
)
WHERE id >= 7000000000000000000
  AND id < 7100000000000000000;

-- 3) 按剩余图片重算种子空间用量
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
