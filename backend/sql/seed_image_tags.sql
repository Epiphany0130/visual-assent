-- ============================================================
-- 按图片内容重打通用标签 + 修复失效图片 URL
--
-- 背景：种子数据沿用了「热门/搞笑/校园…」这类与画面无关的标签，
-- 导致筛选出来的图完全不搭。这里按每张图片的实际内容（人工查看缩略图）
-- 标注 10 个通用内容标签，并修复 va-121~134 这 14 个 404 的图片地址。
--
-- 可重复执行：结果幂等。
-- 依赖：seed_demo_stats.sql / seed_public_gallery.sql 先跑完；本脚本会覆盖前两步的标签。
-- ============================================================

-- 1) 失效图片地址回落到可用的 va-001 ~ va-014
CREATE TEMPORARY TABLE tmp_url_fix (
  old_url VARCHAR(512) NOT NULL PRIMARY KEY,
  new_url VARCHAR(512) NOT NULL
);
INSERT INTO tmp_url_fix (old_url, new_url) VALUES
('https://richardgu.xyz/visual-assets/media/va-121.jpg','https://richardgu.xyz/visual-assets/media/va-001.jpg'),
('https://richardgu.xyz/visual-assets/media/va-122.jpg','https://richardgu.xyz/visual-assets/media/va-002.jpg'),
('https://richardgu.xyz/visual-assets/media/va-123.jpg','https://richardgu.xyz/visual-assets/media/va-003.jpg'),
('https://richardgu.xyz/visual-assets/media/va-124.jpg','https://richardgu.xyz/visual-assets/media/va-004.jpg'),
('https://richardgu.xyz/visual-assets/media/va-125.jpg','https://richardgu.xyz/visual-assets/media/va-005.jpg'),
('https://richardgu.xyz/visual-assets/media/va-126.jpg','https://richardgu.xyz/visual-assets/media/va-006.jpg'),
('https://richardgu.xyz/visual-assets/media/va-127.jpg','https://richardgu.xyz/visual-assets/media/va-007.jpg'),
('https://richardgu.xyz/visual-assets/media/va-128.jpg','https://richardgu.xyz/visual-assets/media/va-008.jpg'),
('https://richardgu.xyz/visual-assets/media/va-129.jpg','https://richardgu.xyz/visual-assets/media/va-009.jpg'),
('https://richardgu.xyz/visual-assets/media/va-130.jpg','https://richardgu.xyz/visual-assets/media/va-010.jpg'),
('https://richardgu.xyz/visual-assets/media/va-131.jpg','https://richardgu.xyz/visual-assets/media/va-011.jpg'),
('https://richardgu.xyz/visual-assets/media/va-132.jpg','https://richardgu.xyz/visual-assets/media/va-012.jpg'),
('https://richardgu.xyz/visual-assets/media/va-133.jpg','https://richardgu.xyz/visual-assets/media/va-013.jpg'),
('https://richardgu.xyz/visual-assets/media/va-134.jpg','https://richardgu.xyz/visual-assets/media/va-014.jpg');

UPDATE picture p
JOIN tmp_url_fix f ON p.url = f.old_url
SET p.url = f.new_url,
    p.thumbnailUrl = IF(p.thumbnailUrl = f.old_url, f.new_url, p.thumbnailUrl);

-- 2) 按图片内容写通用标签
CREATE TEMPORARY TABLE tmp_image_tags (
  url VARCHAR(512) NOT NULL PRIMARY KEY,
  tags VARCHAR(512) NOT NULL
);
INSERT INTO tmp_image_tags (url, tags) VALUES
('https://richardgu.xyz/visual-assets/media/va-001.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-002.jpg','["自然","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-003.jpg','["城市"]'),
('https://richardgu.xyz/visual-assets/media/va-004.jpg','["人物","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-005.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-006.jpg','["静物"]'),
('https://richardgu.xyz/visual-assets/media/va-007.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-008.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-009.jpg','["人物"]'),
('https://richardgu.xyz/visual-assets/media/va-010.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-011.jpg','["交通","静物"]'),
('https://richardgu.xyz/visual-assets/media/va-012.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-013.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-014.jpg','["静物"]'),
('https://richardgu.xyz/visual-assets/media/va-015.jpg','["夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-016.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-017.jpg','["城市","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-018.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-019.jpg','["城市","建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-020.jpg','["自然","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-021.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-022.jpg','["城市","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-023.jpg','["城市","建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-024.jpg','["自然","动物"]'),
('https://richardgu.xyz/visual-assets/media/va-025.jpg','["自然","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-026.jpg','["人物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-027.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-028.jpg','["静物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-029.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-030.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-031.jpg','["人物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-032.jpg','["城市","建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-033.jpg','["自然","夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-034.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-035.jpg','["静物"]'),
('https://richardgu.xyz/visual-assets/media/va-036.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-037.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-038.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-039.jpg','["人物"]'),
('https://richardgu.xyz/visual-assets/media/va-040.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-041.jpg','["城市"]'),
('https://richardgu.xyz/visual-assets/media/va-042.jpg','["城市"]'),
('https://richardgu.xyz/visual-assets/media/va-043.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-044.jpg','["交通"]'),
('https://richardgu.xyz/visual-assets/media/va-045.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-046.jpg','["交通"]'),
('https://richardgu.xyz/visual-assets/media/va-047.jpg','["城市","夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-048.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-049.jpg','["动物"]'),
('https://richardgu.xyz/visual-assets/media/va-050.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-051.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-052.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-053.jpg','["交通"]'),
('https://richardgu.xyz/visual-assets/media/va-054.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-055.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-056.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-057.jpg','["动物"]'),
('https://richardgu.xyz/visual-assets/media/va-058.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-059.jpg','["静物"]'),
('https://richardgu.xyz/visual-assets/media/va-060.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-061.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-062.jpg','["夜景","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-063.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-064.jpg','["城市","建筑","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-065.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-066.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-067.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-068.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-069.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-070.jpg','["自然","动物"]'),
('https://richardgu.xyz/visual-assets/media/va-071.jpg','["城市","夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-072.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-073.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-074.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-075.jpg','["静物"]'),
('https://richardgu.xyz/visual-assets/media/va-076.jpg','["交通"]'),
('https://richardgu.xyz/visual-assets/media/va-077.jpg','["自然","静物"]'),
('https://richardgu.xyz/visual-assets/media/va-078.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-079.jpg','["静物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-080.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-081.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-082.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-083.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-084.jpg','["静物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-085.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-086.jpg','["静物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-087.jpg','["城市","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-088.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-089.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-090.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-091.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-092.jpg','["城市","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-093.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-094.jpg','["自然","静物"]'),
('https://richardgu.xyz/visual-assets/media/va-095.jpg','["自然","建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-096.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-097.jpg','["城市","夜景","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-098.jpg','["人物","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-099.jpg','["动物"]'),
('https://richardgu.xyz/visual-assets/media/va-100.jpg','["静物","室内"]'),
('https://richardgu.xyz/visual-assets/media/va-101.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-102.jpg','["交通"]'),
('https://richardgu.xyz/visual-assets/media/va-103.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-104.jpg','["动物"]'),
('https://richardgu.xyz/visual-assets/media/va-105.jpg','["自然","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-106.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-107.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-108.jpg','["自然","人物"]'),
('https://richardgu.xyz/visual-assets/media/va-109.jpg','["城市","建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-110.jpg','["建筑","夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-111.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-112.jpg','["静物"]'),
('https://richardgu.xyz/visual-assets/media/va-113.jpg','["自然","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-114.jpg','["自然","交通"]'),
('https://richardgu.xyz/visual-assets/media/va-115.jpg','["城市","夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-116.jpg','["建筑"]'),
('https://richardgu.xyz/visual-assets/media/va-117.jpg','["自然"]'),
('https://richardgu.xyz/visual-assets/media/va-118.jpg','["自然","动物"]'),
('https://richardgu.xyz/visual-assets/media/va-119.jpg','["自然","夜景"]'),
('https://richardgu.xyz/visual-assets/media/va-120.jpg','["建筑","夜景"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/ai_generate/1/2026-12-03_c8z4AXfS1fC5Hspc.png','["人物","室内"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/ai_generate/1/2026-12-03_SObAHEA0aTy4rS56.png','["静物"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/ai_generate/1/2026-12-03_tk5bVldaut2gjjNW.png','["夜景","室内"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/ai_generate/1/2026-12-03_U85oLGjWIqQKUNJB.png','["城市","建筑"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/1/2026-12-03_8367jHvNxF3vX0jX.png','["动物","室内"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/1/2026-12-03_bODu0T5pbiEazB2D.png','["自然","动物"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/1/2026-12-03_oOcZHXXACY9P1BWz.jpg','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/1/2026-12-03_YNZKT57udGo2mNZR.jpg','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/3/2026-12-03_oKQl9iREHXsVNUuk.IaC663t2pOZHJT5T7bDSegHaE7','["城市"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/3/2026-12-03_tUkA9bv0GbfKvBYm.EMnZZOcr3sIVNAQS5N7DNQHaEK','["城市","夜景"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/3/2026-12-03_VnzTJjadWzX9LhdB.vveoyd8G0ybrp9xlkLz1iAHaE7','["城市"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/3/2026-12-03_ycgadY1nfwK4M34r.gMTWqrpm8ZR5ofCQfVBDgQHaE7','["城市","建筑"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/public/3/2026-12-03_YClILVNTdpFeKTa0.qGglbOpm6E10Ao1O4doK2AHaE7','["城市","夜景"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128342412903600130/2026-12-03_fP8b5qGAxwGZte4A.jpg','["静物","室内"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128342412903600130/2026-12-03_SnvazvjyK5zjvBGr.jpg','["静物"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_2GOWKcH7e7MQTdbu.jpg','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_8DKZ9Au0vfenPE83.png','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_GhmD0ApHDZj7x3fk.png','["静物"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_gJL6eMiuQws80uTx.jpg','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_ihoLMS5XPt3XCmxh.jpg','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_OHKJ6w8DuFxnLj1H.png','["自然"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_pxnUMn2PnP1lHdYo.png','["静物"]'),
('https://visual-assent-1330648838.cos.ap-beijing.myqcloud.com/space/2128371084983308290/2026-12-03_RSNhfTd0FkJBSb1K.jpg','["静物"]');

UPDATE picture p
JOIN tmp_image_tags t ON p.url = t.url
SET p.tags = t.tags;

-- 3) 种子图片的名称跟着内容走，避免「豹子叫黄昏天台」这种硬伤
UPDATE picture
SET name = CONCAT(
  CASE
    WHEN JSON_CONTAINS(tags, '"动物"') THEN '生灵'
    WHEN JSON_CONTAINS(tags, '"人物"') THEN '人物'
    WHEN JSON_CONTAINS(tags, '"夜景"') THEN '夜色'
    WHEN JSON_CONTAINS(tags, '"城市"') THEN '城市'
    WHEN JSON_CONTAINS(tags, '"建筑"') THEN '建筑'
    WHEN JSON_CONTAINS(tags, '"交通"') THEN '旅途'
    WHEN JSON_CONTAINS(tags, '"室内"') THEN '室内'
    WHEN JSON_CONTAINS(tags, '"静物"') THEN '器物'
    ELSE '山野'
  END,
  ' · ',
  ELT(1 + MOD(id, 6), '暖调', '青柠', '冷灰', '夜色', '胶片', '高反差'),
  ' ',
  LPAD(1 + MOD(id, 24), 2, '0')
)
WHERE id >= 7000000000000000000;

DROP TEMPORARY TABLE tmp_url_fix;
DROP TEMPORARY TABLE tmp_image_tags;
