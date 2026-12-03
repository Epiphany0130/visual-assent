package com.guyuqi.backend.utils;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 颜色相似度工具类。
 *
 * <p>颜色距离使用 CIEDE2000（CIELAB 空间），比直接算 RGB 欧氏距离更符合人眼感知。
 * 约定：距离越小越相似，0 表示完全一致。</p>
 */
public class ColorSimilarUtils {

    private static final Pattern HEX_PATTERN = Pattern.compile("^[0-9a-fA-F]{6}$");

    /** D65 标准光源下的参考白点。 */
    private static final double[] WHITE_POINT = {0.95047, 1.00000, 1.08883};

    private ColorSimilarUtils() {
        // 工具类不需要实例化
    }

    /**
     * 兼容旧接口：把 CIEDE2000 距离映射到 0~1 的相似度（1 为完全相同）。
     * 新代码建议直接使用 {@link #calculateDeltaE(Color, Color)} 并配合阈值。
     */
    public static double calculateSimilarity(Color color1, Color color2) {
        double deltaE = calculateDeltaE(color1, color2);
        return Math.max(0, 1 - deltaE / 100.0);
    }

    /**
     * 根据十六进制颜色代码计算相似度。
     */
    public static double calculateSimilarity(String hexColor1, String hexColor2) {
        Color color1 = parseHex(hexColor1);
        Color color2 = parseHex(hexColor2);
        if (color1 == null || color2 == null) {
            return 0;
        }
        return calculateSimilarity(color1, color2);
    }

    /**
     * 计算两个颜色的 CIEDE2000 色差。
     *
     * @return 色差值，越小越相似；0 表示完全一致
     */
    public static double calculateDeltaE(Color color1, Color color2) {
        if (color1 == null || color2 == null) {
            return Double.MAX_VALUE;
        }
        double[] lab1 = rgbToLab(color1);
        double[] lab2 = rgbToLab(color2);
        return ciede2000(lab1, lab2);
    }

    /**
     * 解析并归一化十六进制颜色。
     *
     * <p>支持 {@code #RRGGBB}、{@code RRGGBB}、{@code #RGB}、{@code 0xRRGGBB}，
     * 其他格式返回 null，避免把模型返回的脏数据直接入库。</p>
     *
     * @param raw 原始颜色字符串
     * @return 归一化后的 {@code #RRGGBB}，无法识别时返回 null
     */
    public static String normalizeHex(String raw) {
        if (raw == null) {
            return null;
        }
        String value = raw.trim();
        if (value.isEmpty()) {
            return null;
        }
        if (value.startsWith("#")) {
            value = value.substring(1);
        } else if (value.startsWith("0x") || value.startsWith("0X")) {
            value = value.substring(2);
        }
        if (value.length() == 3) {
            StringBuilder expanded = new StringBuilder(6);
            for (char c : value.toCharArray()) {
                expanded.append(c).append(c);
            }
            value = expanded.toString();
        }
        if (!HEX_PATTERN.matcher(value).matches()) {
            return null;
        }
        return "#" + value.toUpperCase(Locale.ROOT);
    }

    /**
     * 解析十六进制颜色，无法识别时返回 null。
     */
    public static Color parseHex(String raw) {
        String normalized = normalizeHex(raw);
        if (normalized == null) {
            return null;
        }
        try {
            return Color.decode(normalized);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /**
     * 从图片文件提取主色，作为 AI 分析失败时的兜底。
     *
     * <p>仅依赖 JDK ImageIO，支持 JPEG/PNG/GIF；WebP 等格式读取失败时返回 null。</p>
     *
     * @param file 图片文件
     * @return {@code #RRGGBB}，无法读取时返回 null
     */
    public static String extractDominantColorHex(File file) {
        if (file == null || !file.isFile()) {
            return null;
        }
        try (InputStream inputStream = new FileInputStream(file)) {
            return extractDominantColorHex(ImageIO.read(inputStream));
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * 从图片中提取主色。
     *
     * <p>按 4 bit/通道分桶统计，并对高饱和像素加权，避免大面积白底/黑底压过主体色。</p>
     */
    public static String extractDominantColorHex(BufferedImage image) {
        if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0) {
            return null;
        }
        int width = image.getWidth();
        int height = image.getHeight();
        int step = Math.max(1, Math.min(width, height) / 64);

        Map<Integer, double[]> buckets = new HashMap<>();
        for (int y = 0; y < height; y += step) {
            for (int x = 0; x < width; x += step) {
                int argb = image.getRGB(x, y);
                int alpha = (argb >>> 24) & 0xFF;
                if (alpha < 32) {
                    continue;
                }
                int red = (argb >> 16) & 0xFF;
                int green = (argb >> 8) & 0xFF;
                int blue = argb & 0xFF;
                float[] hsb = Color.RGBtoHSB(red, green, blue, null);
                // 主色应该来自“有颜色且不过暗/过曝”的区域：
                // 高饱和、中等亮度权重更高；近黑和纯白只保留很低的权重，
                // 避免大面积阴影或白底把真正的主体色压掉。
                double weight = (0.15 + hsb[1] * 1.5)
                        * (0.35 + Math.min(hsb[2], 0.9));
                if (hsb[2] < 0.08) {
                    weight *= 0.15;
                } else if (hsb[2] > 0.93 && hsb[1] < 0.10) {
                    weight *= 0.25;
                }
                int bucketKey = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
                double[] bucket = buckets.computeIfAbsent(bucketKey, k -> new double[4]);
                bucket[0] += weight;
                bucket[1] += red * weight;
                bucket[2] += green * weight;
                bucket[3] += blue * weight;
            }
        }
        if (buckets.isEmpty()) {
            return null;
        }
        double[] best = null;
        for (double[] bucket : buckets.values()) {
            if (best == null || bucket[0] > best[0]) {
                best = bucket;
            }
        }
        if (best == null || best[0] <= 0) {
            return null;
        }
        int red = (int) Math.round(best[1] / best[0]);
        int green = (int) Math.round(best[2] / best[0]);
        int blue = (int) Math.round(best[3] / best[0]);
        return String.format("#%02X%02X%02X", red, green, blue);
    }

    private static double[] rgbToLab(Color color) {
        double r = color.getRed() / 255.0;
        double g = color.getGreen() / 255.0;
        double b = color.getBlue() / 255.0;

        r = r <= 0.04045 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4);
        g = g <= 0.04045 ? g / 12.92 : Math.pow((g + 0.055) / 1.055, 2.4);
        b = b <= 0.04045 ? b / 12.92 : Math.pow((b + 0.055) / 1.055, 2.4);

        double x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / WHITE_POINT[0];
        double y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / WHITE_POINT[1];
        double z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / WHITE_POINT[2];

        double fx = labPivot(x);
        double fy = labPivot(y);
        double fz = labPivot(z);

        return new double[]{
                116 * fy - 16,
                500 * (fx - fy),
                200 * (fy - fz)
        };
    }

    private static double labPivot(double value) {
        return value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16.0 / 116.0;
    }

    /**
     * CIEDE2000 色差公式（kL = kC = kH = 1）。
     */
    private static double ciede2000(double[] lab1, double[] lab2) {
        double l1 = lab1[0];
        double a1 = lab1[1];
        double b1 = lab1[2];
        double l2 = lab2[0];
        double a2 = lab2[1];
        double b2 = lab2[2];

        double c1 = Math.hypot(a1, b1);
        double c2 = Math.hypot(a2, b2);
        double cBar = (c1 + c2) / 2.0;
        double cBar7 = Math.pow(cBar, 7);
        double g = 0.5 * (1 - Math.sqrt(cBar7 / (cBar7 + Math.pow(25, 7))));

        double a1Prime = (1 + g) * a1;
        double a2Prime = (1 + g) * a2;
        double c1Prime = Math.hypot(a1Prime, b1);
        double c2Prime = Math.hypot(a2Prime, b2);

        double h1Prime = hueDegrees(a1Prime, b1, c1Prime);
        double h2Prime = hueDegrees(a2Prime, b2, c2Prime);

        double deltaLPrime = l2 - l1;
        double deltaCPrime = c2Prime - c1Prime;
        double deltaHPrime;
        if (c1Prime * c2Prime == 0) {
            deltaHPrime = 0;
        } else {
            double deltaHue = h2Prime - h1Prime;
            if (deltaHue > 180) {
                deltaHue -= 360;
            } else if (deltaHue < -180) {
                deltaHue += 360;
            }
            deltaHPrime = 2 * Math.sqrt(c1Prime * c2Prime) * Math.sin(Math.toRadians(deltaHue / 2.0));
        }

        double lBarPrime = (l1 + l2) / 2.0;
        double cBarPrime = (c1Prime + c2Prime) / 2.0;
        double hBarPrime;
        if (c1Prime * c2Prime == 0) {
            hBarPrime = h1Prime + h2Prime;
        } else {
            double sum = h1Prime + h2Prime;
            if (Math.abs(h1Prime - h2Prime) <= 180) {
                hBarPrime = sum / 2.0;
            } else if (sum < 360) {
                hBarPrime = (sum + 360) / 2.0;
            } else {
                hBarPrime = (sum - 360) / 2.0;
            }
        }

        double t = 1
                - 0.17 * Math.cos(Math.toRadians(hBarPrime - 30))
                + 0.24 * Math.cos(Math.toRadians(2 * hBarPrime))
                + 0.32 * Math.cos(Math.toRadians(3 * hBarPrime + 6))
                - 0.20 * Math.cos(Math.toRadians(4 * hBarPrime - 63));

        double deltaTheta = 30 * Math.exp(-Math.pow((hBarPrime - 275) / 25.0, 2));
        double cBarPrime7 = Math.pow(cBarPrime, 7);
        double rC = 2 * Math.sqrt(cBarPrime7 / (cBarPrime7 + Math.pow(25, 7)));
        double sL = 1 + (0.015 * Math.pow(lBarPrime - 50, 2))
                / Math.sqrt(20 + Math.pow(lBarPrime - 50, 2));
        double sC = 1 + 0.045 * cBarPrime;
        double sH = 1 + 0.015 * cBarPrime * t;
        double rT = -Math.sin(Math.toRadians(2 * deltaTheta)) * rC;

        double termL = deltaLPrime / sL;
        double termC = deltaCPrime / sC;
        double termH = deltaHPrime / sH;
        return Math.sqrt(termL * termL + termC * termC + termH * termH
                + rT * termC * termH);
    }

    private static double hueDegrees(double a, double b, double chroma) {
        if (chroma == 0) {
            return 0;
        }
        double angle = Math.toDegrees(Math.atan2(b, a));
        if (angle < 0) {
            angle += 360;
        }
        return angle;
    }
}
