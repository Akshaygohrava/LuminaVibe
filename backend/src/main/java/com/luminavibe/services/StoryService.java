package com.luminavibe.services;

import com.luminavibe.dtos.StoryDto;
import com.luminavibe.dtos.StoryViewerDto;
import org.springframework.web.multipart.MultipartFile;
import java.util.List;
import java.util.Map;

public interface StoryService {
    StoryDto createStory(Integer userId, MultipartFile[] files, String title, String description);
    List<StoryDto> getActiveStories(Integer userId);
    StoryDto getStoriesByUser(Integer viewerId, Integer targetUserId);
    void deleteStory(Integer userId, Integer storyId);
    void recordStoryView(Integer viewerId, Integer storyId);
    Map<String, Object> toggleStoryLike(Integer userId, Integer storyId);
    List<StoryViewerDto> getStoryInsights(Integer requesterId, Integer storyId);
}
