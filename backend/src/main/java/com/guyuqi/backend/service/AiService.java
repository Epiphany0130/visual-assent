package com.guyuqi.backend.service;

import java.io.File;
import java.util.Map;

/**
 * AI 服务接口（基于 Spring AI / MiMO 模型）
 */
public interface AiService {

    /**
     * 分析图片，返回 AI 洞察数据
     *
     * @param imageUrl 图片公网 URL
     * @return 分析结果 Map，包含 description、tags、style、scene、
     *         dominantColor、dominantHex、colorInfo、aiAnalysis
     */
    Map<String, String> analyzeImage(String imageUrl);

    /** 优先从已上传的本地文件生成模型输入，无法分析时尝试存储后的图片地址。 */
    Map<String, String> analyzeImage(File image, String fallbackUrl);

    /** 返回可用于跨风格搜索的主体通用名，无法识别时返回空串。 */
    String identifySubject(File image, String fallbackUrl);
}
