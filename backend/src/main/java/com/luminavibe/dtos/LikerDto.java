package com.luminavibe.dtos;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class LikerDto {
    @JsonProperty("user_id")
    private Integer userId;

    private String username;

    @JsonProperty("full_name")
    private String fullName;

    @JsonProperty("profile_picture_url")
    private String profilePictureUrl;
}
