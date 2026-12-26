package com.dacn.assistant.web;

import com.dacn.assistant.config.SecurityConfig;
import com.dacn.assistant.model.Models.Document;
import com.dacn.assistant.repo.Repos;
import com.dacn.assistant.service.AiClient;
import com.dacn.assistant.service.ProjectAccess;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

/**
 * Notebook features of the RAG page: Studio outputs, notes, source view and overview.
 * Content is stored by the AI service next to the RAG index of the project; this controller only
 * checks project permissions and translates database document ids to index ids.
 */
@RestController
@RequestMapping("/api/projects/{projectId}")
public class NotebookController {
  private static final Set<String> KINDS =
      Set.of("report", "slides", "audio", "mindmap", "flashcards", "quiz", "table");
  private final Repos.Documents documents;
  private final ProjectAccess access;
  private final SecurityConfig auth;
  private final AiClient ai;

  public NotebookController(Repos.Documents d, ProjectAccess a, SecurityConfig s, AiClient client) {
    documents = d; access = a; auth = s; ai = client;
  }

  record GenerateInput(String kind, Map<String, Object> options, List<Long> documentIds) {}
  record NoteInput(String title, String content, List<Map<String, Object>> refs) {}
  record ItemInput(String title, String content) {}

  @GetMapping("/notebook")
  public Map<String, Object> list(@PathVariable Long projectId) {
    access.require(projectId);
    return ai.post("/rag/notebook/list", Map.of("project_id", projectId));
  }

  @PostMapping("/notebook/generate")
  public Map<String, Object> generate(@PathVariable Long projectId, @RequestBody GenerateInput input) {
    access.write(projectId);
    if (input.kind() == null || !KINDS.contains(input.kind()))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown Studio kind");
    Map<String, Object> body = new HashMap<>();
    body.put("project_id", projectId);
    body.put("kind", input.kind());
    body.put("options", input.options() == null ? Map.of() : input.options());
    body.put("user_id", auth.currentUser());
    if (input.documentIds() != null && !input.documentIds().isEmpty())
      body.put("document_ids", scope(projectId, input.documentIds()));
    return ai.post("/rag/notebook/generate", body);
  }

  @PostMapping("/notebook/notes")
  public Map<String, Object> addNote(@PathVariable Long projectId, @RequestBody NoteInput input) {
    access.write(projectId);
    checkNote(input.title(), input.content());
    Map<String, Object> body = new HashMap<>();
    body.put("project_id", projectId);
    body.put("title", input.title() == null ? "" : input.title());
    body.put("content", input.content() == null ? "" : input.content());
    body.put("refs", input.refs() == null ? List.of() : input.refs());
    body.put("user_id", auth.currentUser());
    return ai.post("/rag/notebook/note", body);
  }

  @GetMapping("/notebook/items/{itemId}")
  public Map<String, Object> item(@PathVariable Long projectId, @PathVariable String itemId) {
    access.require(projectId);
    return ai.post("/rag/notebook/item", ref(projectId, itemId));
  }

  @PutMapping("/notebook/items/{itemId}")
  public Map<String, Object> update(@PathVariable Long projectId, @PathVariable String itemId,
                                    @RequestBody ItemInput input) {
    access.write(projectId);
    checkNote(input.title(), input.content());
    Map<String, Object> body = new HashMap<>(ref(projectId, itemId));
    if (input.title() != null) body.put("title", input.title());
    if (input.content() != null) body.put("content", input.content());
    return ai.post("/rag/notebook/item/update", body);
  }

  @PostMapping("/notebook/items/{itemId}/retry")
  public Map<String, Object> retry(@PathVariable Long projectId, @PathVariable String itemId) {
    access.write(projectId);
    return ai.post("/rag/notebook/item/retry", ref(projectId, itemId));
  }

  @DeleteMapping("/notebook/items/{itemId}")
  public Map<String, Object> delete(@PathVariable Long projectId, @PathVariable String itemId) {
    access.write(projectId);
    return ai.post("/rag/notebook/item/delete", ref(projectId, itemId));
  }

  @PostMapping("/notebook/overview")
  public Map<String, Object> overview(@PathVariable Long projectId) {
    access.require(projectId);
    return ai.post("/rag/notebook/overview", Map.of("project_id", projectId));
  }

  @GetMapping("/documents/{id}/content")
  public Map<String, Object> source(@PathVariable Long projectId, @PathVariable Long id) {
    access.require(projectId);
    return ai.post("/rag/notebook/source",
        Map.of("project_id", projectId, "document_id", document(projectId, id).externalId));
  }

  @PostMapping("/documents/{id}/guide")
  public Map<String, Object> guide(@PathVariable Long projectId, @PathVariable Long id) {
    access.require(projectId);
    return ai.post("/rag/notebook/source/guide",
        Map.of("project_id", projectId, "document_id", document(projectId, id).externalId));
  }

  private Document document(Long projectId, Long id) {
    Document doc = documents.findById(id)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found"));
    access.ensure(projectId.equals(doc.projectId));
    return doc;
  }

  /** Only documents of THIS project can be used; ids are translated to index ids here. */
  private List<String> scope(Long projectId, List<Long> ids) {
    if (ids.size() > 200) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Too many documents selected");
    Set<Long> wanted = new HashSet<>(ids);
    List<String> found = documents.findByProjectIdOrderByCreatedAtDesc(projectId).stream()
        .filter(d -> wanted.contains(d.id)).map(d -> d.externalId).distinct().toList();
    if (found.isEmpty())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nguồn đã chọn không còn trong dự án");
    return found;
  }

  private static Map<String, Object> ref(Long projectId, String itemId) {
    if (!itemId.matches("[a-f0-9]{32}"))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid item id");
    return Map.of("project_id", projectId, "item_id", itemId);
  }

  private static void checkNote(String title, String content) {
    if ((title != null && title.length() > 200) || (content != null && content.length() > 60000))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ghi chú quá dài (tối đa 60.000 ký tự)");
  }
}
