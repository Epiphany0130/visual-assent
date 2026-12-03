package com.guyuqi.backend.controller;

import com.guyuqi.backend.common.BaseResponse;
import com.guyuqi.backend.common.ResultUtils;
import com.guyuqi.backend.model.vo.site.SiteStatsVO;
import com.guyuqi.backend.service.SiteStatsService;
import jakarta.annotation.Resource;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 站点公开信息接口
 */
@RestController
@RequestMapping("/site")
public class SiteController {

    @Resource
    private SiteStatsService siteStatsService;

    /**
     * 首页「06 数据」使用的真实统计，无需登录
     */
    @GetMapping("/stats")
    public BaseResponse<SiteStatsVO> getSiteStats() {
        return ResultUtils.success(siteStatsService.getSiteStats());
    }
}
