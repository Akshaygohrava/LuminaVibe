package com.luminavibe.dtos;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class SharedPostPreviewDto {
    private Integer postId;
    private Integer authorId;
    private String authorUsername;
    private String authorFullName;
    private String authorAvatar;
    private String caption;
    private String thumbnailUrl;
    private String mediaType;
    private Integer likesCount;
    private LocalDateTime createdAt;
    private Boolean unavailable;
}
