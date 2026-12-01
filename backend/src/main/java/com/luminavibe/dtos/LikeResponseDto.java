package com.luminavibe.dtos;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class LikeResponseDto {
    private boolean liked;
    private int count;
    private List<LikerDto> recentLikers;

    public LikeResponseDto(boolean liked, int count) {
        this.liked = liked;
        this.count = count;
    }
}
