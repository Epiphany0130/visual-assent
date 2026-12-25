package com.guyuqi.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.guyuqi.backend.model.dto.picture.PictureBatchUploadRequest;
import com.guyuqi.backend.model.dto.picture.PictureQueryRequest;
import com.guyuqi.backend.model.dto.picture.PictureReviewBatchRequest;
import com.guyuqi.backend.model.dto.picture.PictureReviewRequest;
import com.guyuqi.backend.model.dto.picture.PictureUploadByBatchRequest;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.entity.Picture;
import com.baomidou.mybatisplus.extension.service.IService;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.vo.picture.PictureReviewStatsVO;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.scheduling.annotation.Async;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * @author guyuqi
 * @description 针对表【picture(图片)】的数据库操作Service
 * @createDate 2026-06-09 08:44:37
 */
public interface PictureService extends IService<Picture> {

    /**
     * 上传图片（可重新上传）
     *
     * @param inputSource 输入流
     * @param pictureUploadRequest 图片上传请求对象
     * @param loginUser 登录用户信息
     * @return 图片视图对象
     */
    PictureVO uploadPicture(Object inputSource,
                            PictureUploadRequest pictureUploadRequest,
                            User loginUser);

    /**
     * 构造图片查询条件
     *
     * @param pictureQueryRequest 图片查询请求对象
     * @return 图片查询条件包装器
     */
    QueryWrapper<Picture> getQueryWrapper(PictureQueryRequest pictureQueryRequest);

    /**
     * 获取图片视图对象
     *
     * @param picture 图片实体对象
     * @param request HTTP 请求对象
     * @return 图片视图对象
     */
    PictureVO getPictureVO(Picture picture, HttpServletRequest request);

    /**
     * 获取管理后台审核统计。
     *
     * @return 待审核数与 AI 标记数
     */
    PictureReviewStatsVO getReviewStats();

    /**
     * 分页获取图片封装
     *
     * @param picturePage 图片分页对象
     * @param request HTTP 请求对象
     * @return 图片视图对象分页
     */
    Page<PictureVO> getPictureVOPage(Page<Picture> picturePage, HttpServletRequest request);

    /**
     * 图片校验
     *
     * @param picture 图片实体对象
     */
    void validPicture(Picture picture);

    /**
     * 图片审核
     *
     * @param pictureReviewRequest 图片审核请求对象
     * @param loginUser            登录用户信息
     */
    void doPictureReview(PictureReviewRequest pictureReviewRequest, User loginUser);

    /**
     * 批量审核图片。
     *
     * @param request   批量审核请求
     * @param loginUser 管理员
     * @return 成功处理的图片数
     */
    int doPictureReviewBatch(PictureReviewBatchRequest request, User loginUser);

    /**
     * 补充审核参数
     *
     * @param picture   图片
     * @param loginUser 当前登录用户
     */
    void fillReviewParams(Picture picture, User loginUser);

    /**
     * 批量抓取和创建图片
     *
     * @param pictureUploadByBatchRequest 批量图片抓取请求对象
     * @param loginUser 登录用户信息
     * @return 成功创建的图片数
     */
    Integer uploadPictureByBatch(
            PictureUploadByBatchRequest pictureUploadByBatchRequest,
            User loginUser
    );

    /**
     * 批量上传图片（本地文件）
     *
     * @param files 上传的图片文件数组
     * @param pictureBatchUploadRequest 批量上传请求对象
     * @param loginUser 登录用户信息
     * @return 成功上传的图片视图对象列表
     */
    List<PictureVO> uploadPictureByFiles(MultipartFile[] files,
                                         PictureBatchUploadRequest pictureBatchUploadRequest,
                                         User loginUser);

    /**
     * 图片清理
     *
     * @param oldPicture 旧图片数据
     */
    @Async
    void clearPictureFile(Picture oldPicture);

    /**
     * 检查图片权限
     *
     * @param loginUser 当前登录用户
     * @param picture 图片
     */
    void checkPictureAuth(User loginUser, Picture picture);

    /**
     * 删除图片
     *
     * @param pictureId 图片 id
     * @param loginUser 当前登录用户
     */
    void deletePicture(long pictureId, User loginUser);

    /**
     * 按颜色搜索图片（公共图库或指定空间）
     *
     * @param spaceId 空间 id，为空时搜索公共图库
     * @param picColor 目标颜色（十六进制）
     * @param loginUser 当前登录用户；公共图库允许为空
     * @param limit 返回数量上限
     * @return 相似颜色的图片列表，按色差从小到大排序
     */
    List<PictureVO> searchPictureByColor(Long spaceId, String picColor, User loginUser, int limit);

    /**
     * 把以图搜图返回的 COS URI 映射为公共图库中已审核的图片。
     *
     * <p>只返回公共图库（spaceId 为空）且审核通过的记录，并按 COS 返回的相关度顺序去重。</p>
     *
     * @param cosUris COS 返回的 URI 列表
     * @param limit   返回数量上限
     * @return 匹配的图片列表
     */
    List<Picture> listPublicPicturesByCosUris(List<String> cosUris, int limit);

    /**
     * 获取公共图库中出现频率最高的主色，用于前端色板。
     *
     * @param limit 返回数量上限
     * @return 归一化后的 {@code #RRGGBB} 列表
     */
    List<String> listPublicColorPalette(int limit);

    /**
     * 为缺少主色的历史图片补全主色（调用 AI 视觉分析）。
     *
     * @param limit 单次处理数量上限
     * @return 成功补全的数量
     */
    int backfillDominantColors(int limit, long operatorId);
}
