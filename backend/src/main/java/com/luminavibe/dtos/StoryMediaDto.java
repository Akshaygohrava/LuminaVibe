package com.luminavibe.dtos;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class StoryMediaDto {

    @JsonProperty("media_id")
    private Integer mediaId;

    @JsonProperty("story_id")
    private Integer storyId;

    @JsonProperty("media_url")
    private String mediaUrl;

    @JsonProperty("media_type")
    private String mediaType;

    private String title;

    private String description;

    @JsonProperty("created_at")
    private LocalDateTime createdAt;

    @JsonProperty("likes_count")
    private Integer likesCount = 0;

    @JsonProperty("is_liked")
    private Boolean isLiked = false;

    @JsonProperty("views_count")
    private Integer viewsCount = 0;

    @JsonProperty("is_viewed")
    private Boolean isViewed = false;
}
