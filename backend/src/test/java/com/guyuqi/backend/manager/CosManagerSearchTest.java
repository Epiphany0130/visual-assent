package com.guyuqi.backend.manager;

import com.guyuqi.backend.exception.BusinessException;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CosManagerSearchTest {

    @Test
    void parsesDocumentedJsonResponse() {
        String body = """
                {
                  "ImageResult": [
                    {"URI": "cos://visual-assent-1330648838/public/1/a.webp", "Score": 99},
                    {"URI": "cos://visual-assent-1330648838/public/1/b.webp", "Score": 87}
                  ],
                  "RequestId": "NjYwYzEwYjhfNGQ2ODk0MGJfMjcxxxx"
                }
                """;

        List<String> uris = CosManager.parseHybridSearchUris(body);

        assertEquals(List.of(
                "cos://visual-assent-1330648838/public/1/a.webp",
                "cos://visual-assent-1330648838/public/1/b.webp"
        ), uris);
    }

    @Test
    void parsesSingleJsonResult() {
        String body = """
                {"ImageResult":{"URI":"cos://bucket/public/1/a.webp","Score":90},"RequestId":"x"}
                """;

        assertEquals(List.of("cos://bucket/public/1/a.webp"), CosManager.parseHybridSearchUris(body));
    }

    @Test
    void parsesLegacyXmlResponse() {
        String body = """
                <Response>
                  <ImageResult>
                    <URI>cos://bucket/public/1/a.webp</URI>
                    <Score>90</Score>
                  </ImageResult>
                </Response>
                """;

        assertEquals(List.of("cos://bucket/public/1/a.webp"), CosManager.parseHybridSearchUris(body));
    }

    @Test
    void returnsEmptyWhenNoMatch() {
        assertTrue(CosManager.parseHybridSearchUris("{\"ImageResult\":[],\"RequestId\":\"x\"}").isEmpty());
    }

    @Test
    void rejectsAnInvalidResponseSoTheSearchCanRefund() {
        assertThrows(BusinessException.class, () -> CosManager.parseHybridSearchUris(""));
        assertThrows(BusinessException.class, () -> CosManager.parseHybridSearchUris("not a response"));
        assertThrows(BusinessException.class, () -> CosManager.parseHybridSearchUris("{\"ImageResult\":true}"));
    }

    @Test
    void skipsEntriesWithoutUri() {
        String body = """
                {"ImageResult":[{"Score":90},{"URI":"cos://bucket/public/1/a.webp","Score":87}]}
                """;

        assertEquals(List.of("cos://bucket/public/1/a.webp"), CosManager.parseHybridSearchUris(body));
    }
}
