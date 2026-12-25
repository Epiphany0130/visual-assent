package com.guyuqi.backend.manager.ai;

import cn.hutool.core.util.StrUtil;
import cn.hutool.http.Header;
import cn.hutool.http.HttpRequest;
import cn.hutool.http.HttpResponse;
import cn.hutool.json.JSONObject;
import cn.hutool.json.JSONUtil;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Slf4j
@Component
public class DashScopeImageEditManager {

    @Value("${dashscope.image.base-url}")
    private String baseUrl;

    @Value("${dashscope.image.api-key}")
    private String apiKey;

    public void checkConfiguration() {
        ThrowUtils.throwIf(StrUtil.isBlank(apiKey), ErrorCode.OPERATION_ERROR,
                "阿里云百炼尚未配置 API Key，请在后端设置 DASHSCOPE_API_KEY。");
    }

    public String editImage(String imageUrl, String prompt) {
        JSONObject body = JSONUtil.createObj()
                .set("model", "qwen-image-2.0-pro")
                .set("input", Map.of("messages", List.of(Map.of(
                        "role", "user", "content", List.of(Map.of("image", imageUrl), Map.of("text", prompt))))))
                .set("parameters", Map.of("n", 1, "prompt_extend", false));
        return qwenResult(send(HttpRequest.post(baseUrl + "/services/aigc/multimodal-generation/generation")
                .body(body.toString()), 180_000));
    }

    public JSONObject prepareExpansion(Integer width, Integer height, String ratio, String direction) {
        ThrowUtils.throwIf(width == null || height == null || width <= 0 || height <= 0,
                ErrorCode.PARAMS_ERROR, "原图缺少宽高信息，无法计算扩图比例。");
        return expansionParameters(width, height, ratio, direction);
    }

    public String expandImage(String imageUrl, String prompt, JSONObject parameters) throws InterruptedException {
        JSONObject body = JSONUtil.createObj()
                .set("model", "wanx2.1-imageedit")
                .set("input", Map.of("function", "expand", "base_image_url", imageUrl, "prompt", prompt))
                .set("parameters", parameters);
        JSONObject submitted = send(HttpRequest.post(baseUrl + "/services/aigc/image2image/image-synthesis")
                .header("X-DashScope-Async", "enable").body(body.toString()), 15_000);
        String taskId = submitted.getByPath("output.task_id", String.class);
        ThrowUtils.throwIf(taskId == null || !taskId.matches("[A-Za-z0-9_-]+"),
                ErrorCode.OPERATION_ERROR, "百炼未返回有效的扩图任务 ID。");
        for (int attempt = 0; attempt < 45; attempt++) {
            Thread.sleep(4_000);
            JSONObject result = send(HttpRequest.get(baseUrl + "/tasks/" + taskId), 10_000);
            String status = result.getByPath("output.task_status", String.class);
            if ("SUCCEEDED".equals(status)) {
                return requireImage(result.getByPath("output.results[0].url", String.class));
            }
            if (!"PENDING".equals(status) && !"RUNNING".equals(status)) {
                throw failure(result.getByPath("output.code", String.class), 200, result.getStr("request_id"));
            }
        }
        throw new BusinessException(ErrorCode.OPERATION_ERROR, "百炼扩图任务等待超时，请稍后重试。");
    }

    public static boolean isAnchor(String direction) {
        return direction != null && direction.matches("(top|middle|bottom)_(left|center|right)");
    }

    static JSONObject expansionParameters(int width, int height, String ratio, String direction) {
        String[] parts = ratio.split(":");
        double target = Double.parseDouble(parts[0]) / Double.parseDouble(parts[1]);
        double original = (double) width / height;
        if (isAnchor(direction)) {
            String[] anchor = direction.split("_");
            double canvasHeight = 1.10 * Math.max(height, width / target);
            double extraWidth = canvasHeight * target / width - 1;
            double extraHeight = canvasHeight / height - 1;
            double left = "left".equals(anchor[1]) ? 0 : "right".equals(anchor[1]) ? 1 : 0.5;
            double top = "top".equals(anchor[0]) ? 0 : "bottom".equals(anchor[0]) ? 1 : 0.5;
            JSONObject parameters = JSONUtil.createObj().set("n", 1)
                    .set("left_scale", 1 + extraWidth * left)
                    .set("right_scale", 1 + extraWidth * (1 - left))
                    .set("top_scale", 1 + extraHeight * top)
                    .set("bottom_scale", 1 + extraHeight * (1 - top));
            for (String side : List.of("left", "right", "top", "bottom")) {
                ThrowUtils.throwIf(parameters.getDouble(side + "_scale") > 2, ErrorCode.PARAMS_ERROR,
                        "这个比例和位置需要扩展的范围过大，请选择更接近原图的比例或分步扩展。");
            }
            return parameters;
        }
        boolean horizontal = target > original;
        boolean centered = "center".equals(direction);
        double extra = (horizontal ? target / original : original / target) - 1;
        double scale = 1 + extra / (centered ? 2 : 1);
        ThrowUtils.throwIf(scale > 2, ErrorCode.PARAMS_ERROR,
                "目标扩图比例超出百炼单次扩展范围，请选择更接近原图的比例或分步扩展。");

        JSONObject parameters = JSONUtil.createObj().set("n", 1)
                .set("left_scale", 1).set("right_scale", 1).set("top_scale", 1).set("bottom_scale", 1);
        if (centered) {
            parameters.set(horizontal ? "left_scale" : "top_scale", scale)
                    .set(horizontal ? "right_scale" : "bottom_scale", scale);
        } else {
            String side = switch (direction) {
                case "up" -> "top";
                case "down" -> "bottom";
                default -> direction;
            };
            parameters.set(side + "_scale", scale);
        }
        return parameters;
    }

    static String qwenResult(JSONObject response) {
        var content = response.getByPath("output.choices[0].message.content", cn.hutool.json.JSONArray.class);
        if (content != null) {
            for (int i = 0; i < content.size(); i++) {
                String image = content.getJSONObject(i).getStr("image");
                if (StrUtil.isNotBlank(image)) {
                    return image;
                }
            }
        }
        return requireImage(null);
    }

    private static String requireImage(String imageUrl) {
        ThrowUtils.throwIf(StrUtil.isBlank(imageUrl), ErrorCode.OPERATION_ERROR, "百炼未返回生成图片。");
        return imageUrl;
    }

    private JSONObject send(HttpRequest request, int timeout) {
        checkConfiguration();
        try (HttpResponse response = request.header(Header.AUTHORIZATION, "Bearer " + apiKey)
                .header(Header.CONTENT_TYPE, "application/json").timeout(timeout).execute()) {
            JSONObject body;
            try {
                body = JSONUtil.parseObj(response.body());
            } catch (RuntimeException e) {
                throw failure(null, response.getStatus(), null);
            }
            if (!response.isOk() || StrUtil.isNotBlank(body.getStr("code"))) {
                throw failure(body.getStr("code"), response.getStatus(), body.getStr("request_id"));
            }
            return body;
        }
    }

    private BusinessException failure(String code, int status, String requestId) {
        log.warn("百炼图片请求失败, httpStatus={}, code={}, requestId={}", status, code, requestId);
        String message;
        if (status == 402 || "Arrearage".equals(code) || "AccountArrearage".equals(code)) {
            message = "百炼计费校验未通过，请检查阿里云账户额度和模型服务状态。";
        } else if (status == 401 || status == 403) {
            message = "百炼拒绝访问，请检查 API Key、业务空间和模型权限。";
        } else if (status == 429) {
            message = "百炼图片请求过于频繁，请稍后重试。";
        } else {
            message = "百炼未能生成图片，请检查原图是否可访问或稍后重试。";
        }
        return new BusinessException(ErrorCode.OPERATION_ERROR, message);
    }
}
