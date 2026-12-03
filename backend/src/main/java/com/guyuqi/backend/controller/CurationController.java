package com.guyuqi.backend.controller;

import com.guyuqi.backend.common.BaseResponse;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.common.ResultUtils;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.enums.SpaceTypeEnum;
import com.guyuqi.backend.service.CurationService;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.service.SpaceService;
import com.guyuqi.backend.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/curation")
@RequiredArgsConstructor
public class CurationController {
    private final CurationService curation;
    private final UserService users;
    private final PictureService pictures;
    private final SpaceService spaces;

    public record Prompt(String prompt) {}

    @PostMapping("/search")
    public BaseResponse<CurationService.Board> search(@RequestBody Prompt input, HttpServletRequest request) {
        users.getLoginUser(request);
        return ResultUtils.success(curation.curate(input.prompt()));
    }

    @PostMapping("/boards")
    public BaseResponse<String> save(@RequestBody CurationService.Snapshot input, HttpServletRequest request) {
        return ResultUtils.success(curation.save(users.getLoginUser(request).getId(), input));
    }

    @GetMapping("/boards")
    public BaseResponse<List<CurationService.Saved>> list(HttpServletRequest request) {
        return ResultUtils.success(curation.list(users.getLoginUser(request).getId()));
    }

    @GetMapping("/boards/{id}")
    public BaseResponse<CurationService.Board> open(@PathVariable String id, HttpServletRequest request) {
        return ResultUtils.success(curation.open(users.getLoginUser(request).getId(), id));
    }

    @PostMapping("/collect/{id}")
    public BaseResponse<String> collect(@PathVariable Long id, HttpServletRequest request) {
        var user = users.getLoginUser(request);
        Picture picture = pictures.getOne(CurationService.publicPictures().eq(Picture::getId, id));
        if (picture == null) throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "公共图片不存在");
        Space space = spaces.lambdaQuery().eq(Space::getUserId, user.getId())
                .eq(Space::getSpaceType, SpaceTypeEnum.PRIVATE.getValue()).one();
        if (space == null) throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "请先在我的空间创建私有空间");
        PictureUploadRequest upload = new PictureUploadRequest();
        upload.setSpaceId(space.getId());
        upload.setPicName(picture.getName());
        pictures.uploadPicture(picture.getUrl(), upload, user);
        return ResultUtils.success(space.getId().toString());
    }
}
