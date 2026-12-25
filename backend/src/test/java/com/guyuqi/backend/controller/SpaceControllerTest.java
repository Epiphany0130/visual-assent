package com.guyuqi.backend.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.vo.space.SpaceVO;
import com.guyuqi.backend.model.vo.user.UserVO;
import com.guyuqi.backend.service.SpaceService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

class SpaceControllerTest {

    @Test
    void adminSpaceListIncludesTheCreator() throws Exception {
        var controller = new SpaceController();
        var spaceService = mock(SpaceService.class);
        ReflectionTestUtils.setField(controller, "spaceService", spaceService);

        var space = new Space();
        space.setUserId(42L);
        var spaces = new Page<Space>(1, 10, 1);
        spaces.setRecords(List.of(space));
        when(spaceService.page(any(), any())).thenReturn(spaces);

        var creator = new UserVO();
        creator.setId(42L);
        creator.setUserName("空间创建人");
        var spaceVO = SpaceVO.objToVo(space);
        spaceVO.setUser(creator);
        var views = new Page<SpaceVO>(1, 10, 1);
        views.setRecords(List.of(spaceVO));
        when(spaceService.getSpaceVOPage(same(spaces), any())).thenReturn(views);

        MockMvcBuilders.standaloneSetup(controller).build()
                .perform(post("/space/list/page").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].userId").value(42))
                .andExpect(jsonPath("$.data.records[0].user.userName").value("空间创建人"));
    }
}
