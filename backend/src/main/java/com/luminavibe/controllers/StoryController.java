package com.luminavibe.controllers;

import com.luminavibe.dtos.StoryDto;
import com.luminavibe.dtos.StoryViewerDto;
import com.luminavibe.entities.User;
import com.luminavibe.services.StoryService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/stories")
@CrossOrigin
public class StoryController {

    @Autowired
    private StoryService storyService;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<StoryDto> createStory(
            @RequestParam(value = "files", required = false) MultipartFile[] files,
            @RequestParam(value = "file", required = false) MultipartFile singleFile,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "description", required = false) String description) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        MultipartFile[] filesToUpload = files;
        if ((filesToUpload == null || filesToUpload.length == 0) && singleFile != null) {
            filesToUpload = new MultipartFile[]{ singleFile };
        }

        StoryDto storyDto = storyService.createStory(user.getUserId(), filesToUpload, title, description);
        return new ResponseEntity<>(storyDto, HttpStatus.CREATED);
    }

    @GetMapping
    public ResponseEntity<List<StoryDto>> getActiveStories() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        List<StoryDto> stories = storyService.getActiveStories(user.getUserId());
        return ResponseEntity.ok(stories);
    }

    @GetMapping("/user/{targetUserId}")
    public ResponseEntity<StoryDto> getStoriesByUser(@PathVariable("targetUserId") Integer targetUserId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        StoryDto story = storyService.getStoriesByUser(user.getUserId(), targetUserId);
        if (story == null) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(story);
    }

    @DeleteMapping("/{storyId}")
    public ResponseEntity<Void> deleteStory(@PathVariable("storyId") Integer storyId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        storyService.deleteStory(user.getUserId(), storyId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{storyId}/view")
    public ResponseEntity<Map<String, Object>> recordView(@PathVariable("storyId") Integer storyId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        storyService.recordStoryView(user.getUserId(), storyId);
        return ResponseEntity.ok(Map.of("viewed", true));
    }

    @PostMapping("/{storyId}/like")
    public ResponseEntity<Map<String, Object>> toggleLike(@PathVariable("storyId") Integer storyId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        return ResponseEntity.ok(storyService.toggleStoryLike(user.getUserId(), storyId));
    }

    @GetMapping("/{storyId}/insights")
    public ResponseEntity<List<StoryViewerDto>> getInsights(@PathVariable("storyId") Integer storyId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = (User) auth.getPrincipal();

        return ResponseEntity.ok(storyService.getStoryInsights(user.getUserId(), storyId));
    }
}
