package com.guyuqi.backend.service;

import com.guyuqi.backend.model.vo.site.SiteStatsVO;

/**
 * 站点公开统计服务
 */
public interface SiteStatsService {

    /**
     * 汇总首页展示用的真实统计数字
     *
     * @return 站点统计
     */
    SiteStatsVO getSiteStats();
}
