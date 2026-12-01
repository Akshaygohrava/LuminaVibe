package com.luminavibe.repositories;

import com.luminavibe.entities.StoryView;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StoryViewRepository extends JpaRepository<StoryView, Integer> {
    boolean existsByStoryStoryIdAndUserUserId(Integer storyId, Integer userId);
    Optional<StoryView> findByStoryStoryIdAndUserUserId(Integer storyId, Integer userId);
    List<StoryView> findByStoryStoryIdOrderByViewedAtDesc(Integer storyId);
    int countByStoryStoryId(Integer storyId);
    void deleteByStoryStoryId(Integer storyId);
}
