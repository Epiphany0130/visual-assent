package com.guyuqi.backend.utils;

import cn.hutool.core.io.FileUtil;
import cn.hutool.http.HttpRequest;
import cn.hutool.http.HttpResponse;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.URI;
import java.nio.file.Files;
import java.util.Locale;

/**
 * 安全的远程图片下载工具。
 *
 * <p>以图搜图支持通过 URL 传图，如果直接下载用户传入的 URL，会带来 SSRF 风险
 * （例如访问 {@code http://127.0.0.1}、云厂商元数据地址）。这里统一限制协议、
 * 目标地址、响应类型和文件大小。</p>
 */
public final class SafeImageDownloadUtils {

    private static final long DEFAULT_MAX_BYTES = 10L * 1024 * 1024;

    private SafeImageDownloadUtils() {
    }

    /**
     * 下载远程图片到本地临时文件。
     *
     * @param imageUrl 图片 URL
     * @param target   目标文件
     */
    public static void download(String imageUrl, File target) {
        download(imageUrl, target, DEFAULT_MAX_BYTES);
    }

    /**
     * 下载远程图片到本地临时文件。
     *
     * @param imageUrl 图片 URL
     * @param target   目标文件
     * @param maxBytes 最大字节数
     */
    public static void download(String imageUrl, File target, long maxBytes) {
        if (target == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "临时文件不能为空");
        }
        URI uri;
        try {
            uri = URI.create(imageUrl);
        } catch (Exception e) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "图片 URL 格式错误");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "仅支持 http/https 图片地址");
        }
        if (uri.getHost() == null || uri.getHost().isBlank()) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "图片 URL 缺少主机名");
        }
        if (uri.getUserInfo() != null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "图片 URL 不能包含用户信息");
        }
        assertPublicHost(uri.getHost());

        try (HttpResponse response = HttpRequest.get(imageUrl)
                .setFollowRedirects(false)
                .timeout(10_000)
                .execute()) {
            int status = response.getStatus();
            if (status < 200 || status >= 300) {
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "图片下载失败，状态码：" + status);
            }
            String contentType = response.header("Content-Type");
            if (contentType != null && !contentType.isBlank()) {
                String normalized = contentType.toLowerCase(Locale.ROOT);
                if (!normalized.startsWith("image/") && !normalized.startsWith("application/octet-stream")) {
                    throw new BusinessException(ErrorCode.PARAMS_ERROR, "该 URL 不是图片资源");
                }
            }
            long contentLength = response.contentLength();
            if (contentLength > maxBytes) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "图片大小不能超过 10MB");
            }
            copyWithLimit(response.bodyStream(), target, maxBytes);
        } catch (BusinessException e) {
            FileUtil.del(target);
            throw e;
        } catch (Exception e) {
            FileUtil.del(target);
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "图片下载失败，请检查图片地址");
        }
    }

    public static void copyImage(InputStream inputStream, File target) throws IOException {
        copyWithLimit(inputStream, target, DEFAULT_MAX_BYTES);
    }

    private static void copyWithLimit(InputStream inputStream, File target, long maxBytes) throws IOException {
        if (inputStream == null) {
            throw new IOException("响应体为空");
        }
        long total = 0;
        byte[] buffer = new byte[8192];
        try (InputStream in = inputStream; OutputStream out = Files.newOutputStream(target.toPath())) {
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new BusinessException(ErrorCode.PARAMS_ERROR, "图片大小不能超过 10MB");
                }
                out.write(buffer, 0, read);
            }
        }
        if (total == 0) {
            throw new IOException("下载内容为空");
        }
    }

    private static void assertPublicHost(String host) {
        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);
            if (addresses.length == 0) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "无法解析图片地址");
            }
            for (InetAddress address : addresses) {
                if (!isPublicAddress(address)) {
                    throw new BusinessException(ErrorCode.PARAMS_ERROR, "图片地址不允许访问内网资源");
                }
            }
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "无法解析图片地址");
        }
    }

    private static boolean isPublicAddress(InetAddress address) {
        if (address.isAnyLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()
                || address.isSiteLocalAddress()
                || address.isMulticastAddress()) {
            return false;
        }
        byte[] bytes = address.getAddress();
        if (bytes.length == 4) {
            int first = bytes[0] & 0xFF;
            int second = bytes[1] & 0xFF;
            if (first == 0 || first == 10 || first == 127) {
                return false;
            }
            // CGNAT 100.64.0.0/10
            if (first == 100 && second >= 64 && second <= 127) {
                return false;
            }
            // 云厂商元数据/链路本地
            if (first == 169 && second == 254) {
                return false;
            }
            // 192.0.0.0/24（保留地址）
            if (first == 192 && second == 0) {
                return false;
            }
            // 说明：198.18.0.0/15 是基准测试保留网段，部分本地代理会用它做 fake-IP
            // （本项目开发环境即如此），因此不按内网地址拦截；真正的内网地址
            // （10/8、172.16/12、192.168/16、127/8、169.254/16）仍会被拒绝。
            return first < 224;
        }
        if (bytes.length == 16) {
            // IPv6 唯一本地地址 fc00::/7
            return (bytes[0] & 0xFE) != 0xFC;
        }
        return false;
    }
}
