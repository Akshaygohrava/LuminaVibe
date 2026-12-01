package com.luminavibe.controllers;

import com.luminavibe.dtos.LoginRequest;
import com.luminavibe.dtos.LoginResponse;
import com.luminavibe.dtos.UserDto;
import com.luminavibe.entities.User;
import com.luminavibe.security.jwt.JwtUtils;
import org.modelmapper.ModelMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/auth")
@CrossOrigin(origins = "https://luminavibe-two.vercel.app")
public class AuthController {

    @Autowired
    private AuthenticationManager authenticationManager;

    @Autowired
    private JwtUtils jwtUtils;

    @Autowired
    private ModelMapper modelMapper;

    @Autowired
    private com.luminavibe.services.BaseUrlService baseUrlService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest loginRequest) {
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(loginRequest.getEmail(), loginRequest.getPassword())
            );

            SecurityContextHolder.getContext().setAuthentication(authentication);

            User user = (User) authentication.getPrincipal();

            boolean staySignedIn = Boolean.TRUE.equals(loginRequest.getStaySignedIn());
            long expirationMs = staySignedIn ? (24L * 60 * 60 * 1000) : (2L * 60 * 60 * 1000);
            String token = jwtUtils.generateTokenFromUsername(user, expirationMs);

            UserDto dto = modelMapper.map(user, UserDto.class);
            dto.setUsername(user.getActualUsername());
            dto.setProfilePictureUrl(baseUrlService.fixUrl(dto.getProfilePictureUrl()));

            LoginResponse response = new LoginResponse(token, dto, expirationMs);

            return ResponseEntity.ok(response);
        } catch (AuthenticationException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Bad credentials: " + e.getMessage());
        }
    }
}
