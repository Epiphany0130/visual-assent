package com.guyuqi.backend.service;

import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.mapper.PictureMapper;
import com.guyuqi.backend.model.entity.Picture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.File;
import java.util.LinkedHashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class ImageSearchService {
    private final CosManager cosManager;
    private final PictureService pictures;
    private final AiService ai;
    private final PictureMapper mapper;

    public List<Picture> search(File file, String url, int limit, int threshold) {
        // COS 候选中可能有私有图片、缩略图和原图副本。
        int fetchLimit = Math.min(100, Math.max(limit * 5, limit + 10));
        List<String> uris = cosManager.searchByImage(url, fetchLimit, threshold);
        List<Picture> visual = uris.isEmpty() ? List.of() : pictures.listPublicPicturesByCosUris(uris, limit);
        // 用户主动提高阈值时只返回满足视觉相似度要求的图片。
        if (threshold > 80 || (limit == 1 && !visual.isEmpty())) return visual;

        var ranked = new LinkedHashMap<Long, Picture>();
        if (!visual.isEmpty()) ranked.put(visual.getFirst().getId(), visual.getFirst());
        try {
            String subject = ai.identifySubject(file, url);
            if (subject != null && !subject.isBlank()) {
                for (Picture match : mapper.findPublicBySubject(subject, limit)) {
                    ranked.putIfAbsent(match.getId(), match);
                }
            }
        } catch (RuntimeException e) {
            log.warn("搜图主体匹配失败，保留视觉结果: {}", e.getClass().getSimpleName());
        }
        visual.forEach(pic -> ranked.putIfAbsent(pic.getId(), pic));
        return ranked.values().stream().limit(limit).toList();
    }
}
