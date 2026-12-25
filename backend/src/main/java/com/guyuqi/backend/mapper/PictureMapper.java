package com.guyuqi.backend.mapper;

import com.guyuqi.backend.model.entity.Picture;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/**
* @author guyuqi
* @description 针对表【picture(图片)】的数据库操作Mapper
* @createDate 2026-06-09 08:44:37
* @Entity com.guyuqi.backend.model.entity.Picture
*/
public interface PictureMapper extends BaseMapper<Picture> {

    @Select("""
            SELECT * FROM picture
            WHERE isDelete = 0 AND spaceId IS NULL AND reviewStatus = 1
              AND (LOCATE(#{subject}, name) > 0 OR LOCATE(#{subject}, tags) > 0
                OR LOCATE(#{subject}, introduction) > 0 OR LOCATE(#{subject}, aiAnalysis) > 0)
            ORDER BY CASE WHEN LOCATE(#{subject}, name) > 0 THEN 0
                          WHEN LOCATE(#{subject}, tags) > 0 THEN 1 ELSE 2 END, id DESC
            LIMIT #{limit}
            """)
    List<Picture> findPublicBySubject(@Param("subject") String subject, @Param("limit") int limit);
}
