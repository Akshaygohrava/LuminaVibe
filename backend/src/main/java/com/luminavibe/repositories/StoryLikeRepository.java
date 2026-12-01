package com.luminavibe.repositories;

import com.luminavibe.entities.StoryLike;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StoryLikeRepository extends JpaRepository<StoryLike, Integer> {
    boolean existsByStoryStoryIdAndUserUserId(Integer storyId, Integer userId);
    Optional<StoryLike> findByStoryStoryIdAndUserUserId(Integer storyId, Integer userId);
    List<StoryLike> findByStoryStoryIdOrderByCreatedAtDesc(Integer storyId);
    int countByStoryStoryId(Integer storyId);
    void deleteByStoryStoryId(Integer storyId);
}
