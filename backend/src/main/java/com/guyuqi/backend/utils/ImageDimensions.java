package com.guyuqi.backend.utils;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;

import javax.imageio.ImageIO;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

public record ImageDimensions(int width, int height) {

    public static ImageDimensions read(File file) throws IOException {
        try (var input = ImageIO.createImageInputStream(file)) {
            var readers = ImageIO.getImageReaders(input);
            if (readers.hasNext()) {
                var reader = readers.next();
                try {
                    reader.setInput(input);
                    return new ImageDimensions(reader.getWidth(0), reader.getHeight(0));
                } finally {
                    reader.dispose();
                }
            }
        }

        try (InputStream input = Files.newInputStream(file.toPath())) {
            byte[] header = input.readNBytes(30);
            if (header.length == 30 && tag(header, 0).equals("RIFF") && tag(header, 8).equals("WEBP")) {
                switch (tag(header, 12)) {
                    case "VP8X":
                        return new ImageDimensions(1 + littleEndian(header, 24, 3), 1 + littleEndian(header, 27, 3));
                    case "VP8L":
                        if ((header[20] & 255) == 0x2f) {
                            int bits = littleEndian(header, 21, 4);
                            return new ImageDimensions(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
                        }
                        break;
                    case "VP8 ":
                        if (header[23] == (byte) 0x9d && header[24] == 1 && header[25] == 0x2a) {
                            return new ImageDimensions(littleEndian(header, 26, 2) & 0x3fff,
                                    littleEndian(header, 28, 2) & 0x3fff);
                        }
                        break;
                    default:
                        break;
                }
            }
        }
        throw new BusinessException(ErrorCode.OPERATION_ERROR, "无法读取实际图片尺寸。");
    }

    public boolean matchesRatio(String ratio) {
        String[] parts = ratio.split(":");
        double target = Double.parseDouble(parts[0]) / Double.parseDouble(parts[1]);
        // 允许扩图模型将画布边长对齐到内部像素网格。
        return Math.abs((double) width / height / target - 1) <= 0.03;
    }

    private static String tag(byte[] bytes, int offset) {
        return new String(bytes, offset, 4, StandardCharsets.US_ASCII);
    }

    private static int littleEndian(byte[] bytes, int offset, int count) {
        int value = 0;
        for (int i = 0; i < count; i++) {
            value |= (bytes[offset + i] & 255) << (8 * i);
        }
        return value;
    }
}
