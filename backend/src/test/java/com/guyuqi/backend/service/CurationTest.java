package com.guyuqi.backend.service;

import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.assertEquals;

class CurationTest {
    @Test
    void ignoresInventedAndDuplicateIdsAndKeepsSimilarSeparate() {
        var ranked = List.of(
                new Curation.Pick("invented", "不存在", ""),
                new Curation.Pick("2", "冷色", "缺少建筑线条"),
                new Curation.Pick("1", "冷色建筑", ""),
                new Curation.Pick("1", "重复", ""));
        var selection = Curation.select(ranked, Set.of("1", "2"), Set.of("1", "2"), 8);
        assertEquals(List.of("1"), selection.matches().stream().map(Curation.Pick::id).toList());
        assertEquals(List.of("2"), selection.similar().stream().map(Curation.Pick::id).toList());
    }

    @Test
    void neverTreatsWrongDimensionsAsExact() {
        var selection = Curation.select(List.of(new Curation.Pick("2", "冷色", "")),
                Set.of("2"), Set.of(), 8);
        assertEquals(0, selection.matches().size());
        assertEquals("方向或尺寸与要求不同", selection.similar().getFirst().difference());
    }
}
