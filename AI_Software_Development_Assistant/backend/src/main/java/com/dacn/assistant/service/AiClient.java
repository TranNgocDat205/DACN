package com.dacn.assistant.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.util.Map;

@Service
public class AiClient {
    private final RestClient client;
    private final String address;

    public AiClient(@Value("${app.ai-url}") String baseUrl,
                    @Value("${app.ai-internal-key}") String internalKey) {
        // Force regular HTTP/1.1 for the local FastAPI / Uvicorn server.
        // The default RestClient transport can negotiate a protocol that Uvicorn rejects.
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(240000); // 240s; must exceed FastAPI LLM read timeout (180s, max 210s).

        this.address = checkedAddress(baseUrl);
        this.client = RestClient.builder()
                .requestFactory(factory)
                .baseUrl(address)
                .defaultHeader("X-Internal-Key", internalKey)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    /** Local FastAPI over HTTP, or a deployed AI service over HTTPS (the internal key travels in a header). */
    static String checkedAddress(String raw) {
        String url = raw == null ? "" : raw.trim().replaceAll("/+$", "");
        if (!url.isEmpty() && !url.contains("://")) url = "https://" + url;
        if (!url.matches("http://(127\\.0\\.0\\.1|localhost)(:\\d+)?|https://[A-Za-z0-9.-]+(:\\d+)?"))
            throw new IllegalArgumentException("AI_SERVICE_URL must be http://localhost:8000 for local use, "
                    + "or the https:// address of the deployed AI service without a path");
        return url;
    }

    /** FastAPI answers {"detail":"..."}: show the reason itself, not the JSON around it. */
    private static String reason(String body) {
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("\"detail\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(body);
        String text = m.find() ? m.group(1).replace("\\\"", "\"") : body;
        return text.length() > 350 ? text.substring(0, 350) : text;
    }

    private static boolean clientFault(RestClientResponseException ex) {
        return ex.getStatusCode().is4xxClientError() && ex.getStatusCode().value() != 401;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> status() {
        try {
            return client.get().uri("/health").retrieve().body(Map.class);
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "AI service health check failed: ensure the AI service is running at " + address, ex);
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> post(String path, Object payload) {
        try {
            return client.post().uri(path).contentType(MediaType.APPLICATION_JSON)
                    .body(payload).retrieve().body(Map.class);
        } catch (RestClientResponseException ex) {
            String detail = ex.getResponseBodyAsString();
            String message;
            if (ex.getStatusCode().value() == 401) {
                message = "AI internal key mismatch: verify both AI_INTERNAL_KEY values and restart both services";
            } else if (detail.contains("Invalid HTTP request received")) {
                message = "FastAPI rejected the HTTP request format. Verify AI_SERVICE_URL uses http://, "
                        + "replace AiClient.java with HTTP/1.1 fix, and restart Spring Boot";
            } else {
                message = "AI service: " + reason(detail);
            }
            throw new ResponseStatusException(clientFault(ex) ? HttpStatus.BAD_REQUEST : HttpStatus.BAD_GATEWAY,
                    message, ex);
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Cannot contact the AI service at " + address + ": "
                    + ex.getClass().getSimpleName() + " (check AI_SERVICE_URL and the AI service log)", ex);
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> upload(Long projectId, MultipartFile file) throws IOException {
        MultiValueMap<String, Object> data = new LinkedMultiValueMap<>();
        data.add("project_id", String.valueOf(projectId));
        data.add("file", new ByteArrayResource(file.getBytes()) {
            @Override public String getFilename() { return file.getOriginalFilename(); }
        });
        try {
            return client.post().uri("/rag/upload")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(data).retrieve().body(Map.class);
        } catch (RestClientResponseException ex) {
            // Surface FastAPI's own reason (e.g. "Ollama chưa chạy", "Invalid DOCX") to the user.
            throw new ResponseStatusException(clientFault(ex) ? HttpStatus.BAD_REQUEST : HttpStatus.BAD_GATEWAY,
                    "AI service: " + reason(ex.getResponseBodyAsString()), ex);
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "AI document upload failed (HTTP/1.1): " + ex.getClass().getSimpleName(), ex);
        }
    }

    /** Delete the document from the RAG index.
     * Returns true only when that specific document is already absent.
     * A generic 404 (e.g. missing FastAPI route) is NOT treated as success.
     */
    @SuppressWarnings("unchecked")
    public boolean deleteDoc(Long projectId, String docId) {
        try {
            Map<String, Object> result = client.delete()
                    .uri("/rag/documents/{project}/{doc}", projectId, docId)
                    .retrieve().body(Map.class);
            return result != null && Boolean.TRUE.equals(result.get("already_missing"));
        } catch (RestClientResponseException ex) {
            // Backward compatibility with old FastAPI: this exact body means
            // the requested entry is already absent, so SQL metadata can be cleaned up.
            String body = ex.getResponseBodyAsString();
            if (ex.getStatusCode().value() == 404 &&
                    body.replace(" ", "").replace("\n", "").equals("{\"detail\":\"Document not found\"}".replace(" ", ""))) {
                return true;
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "AI document delete failed (HTTP " + ex.getStatusCode().value() + ")", ex);
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "AI document delete failed: cannot reach FastAPI", ex);
        }
    }
}
