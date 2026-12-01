package com.luminavibe.services.impl;

import com.luminavibe.dtos.ConversationDto;
import com.luminavibe.dtos.MessageDto;
import com.luminavibe.dtos.SharedPostPreviewDto;
import com.luminavibe.entities.Message;
import com.luminavibe.entities.Post;
import com.luminavibe.entities.PostMedia;
import com.luminavibe.entities.TargetType;
import com.luminavibe.entities.User;
import com.luminavibe.repositories.LikeRepository;
import com.luminavibe.repositories.MessageRepository;
import com.luminavibe.repositories.PostRepository;
import com.luminavibe.repositories.UserRepository;
import com.luminavibe.services.BaseUrlService;
import com.luminavibe.services.MessageService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@Transactional
public class MessageServiceImpl implements MessageService {

    private static final String DEFAULT_USER_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop";

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PostRepository postRepository;

    @Autowired
    private LikeRepository likeRepository;

    @Autowired
    private BaseUrlService baseUrlService;

    @Override
    public MessageDto sendMessage(Integer senderId, Integer receiverId, String content, Integer sharedPostId) {
        User sender = userRepository.findById(senderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sender not found"));
        User receiver = userRepository.findById(receiverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Receiver not found"));

        String finalContent = (content != null && !content.trim().isEmpty())
                ? content.trim()
                : (sharedPostId != null ? "Shared a post" : "");

        Message msg = new Message();
        msg.setSender(sender);
        msg.setReceiver(receiver);
        msg.setContent(finalContent);
        msg.setSharedPostId(sharedPostId);
        msg.setIsRead(false);

        Message saved = messageRepository.save(msg);
        return convertToDto(saved);
    }

    @Override
    public List<MessageDto> getChatHistory(Integer userId1, Integer userId2) {
        List<Message> history = messageRepository.findChatHistory(userId1, userId2);
        return history.stream().map(this::convertToDto).collect(Collectors.toList());
    }

    @Override
    public List<ConversationDto> getConversationsList(Integer userId) {
        List<Message> conversations = messageRepository.findConversations(userId);
        List<ConversationDto> dtos = new ArrayList<>();

        for (Message m : conversations) {
            User otherUser = m.getSender().getUserId().equals(userId) ? m.getReceiver() : m.getSender();
            ConversationDto dto = new ConversationDto();
            dto.setOtherUserId(otherUser.getUserId());
            dto.setOtherUsername(otherUser.getActualUsername());
            dto.setOtherFullName(otherUser.getFullName());
            dto.setOtherProfilePictureUrl(baseUrlService.fixUrl(otherUser.getProfilePictureUrl()));
            String preview = m.getSharedPostId() != null
                    ? (m.getContent() != null && !m.getContent().equals("Shared a post") ? "📎 Shared a post: " + m.getContent() : "📎 Shared a post")
                    : m.getContent();
            dto.setLastMessage(preview);
            dto.setLastMessageTime(m.getCreatedAt());
            dto.setLastMessageIsRead(m.getIsRead());
            dto.setLastMessageSentByMe(m.getSender().getUserId().equals(userId));
            dtos.add(dto);
        }

        return dtos;
    }

    @Override
    public void markAsRead(Integer senderId, Integer receiverId) {
        List<Message> unread = messageRepository.findBySenderUserIdAndReceiverUserIdAndIsReadFalse(senderId, receiverId);
        for (Message m : unread) {
            m.setIsRead(true);
            m.setReadAt(LocalDateTime.now());
        }
        messageRepository.saveAll(unread);
    }

    @Override
    public long getUnreadMessagesCount(Integer userId) {
        return messageRepository.countByReceiverUserIdAndIsReadFalse(userId);
    }

    private MessageDto convertToDto(Message m) {
        if (m == null) return null;
        MessageDto dto = new MessageDto();
        dto.setMessageId(m.getMessageId());
        dto.setSenderId(m.getSender().getUserId());
        dto.setSenderUsername(m.getSender().getActualUsername());
        dto.setReceiverId(m.getReceiver().getUserId());
        dto.setReceiverUsername(m.getReceiver().getActualUsername());
        dto.setContent(m.getContent());
        dto.setSharedPostId(m.getSharedPostId());
        dto.setIsRead(m.getIsRead());
        dto.setReadAt(m.getReadAt());
        dto.setCreatedAt(m.getCreatedAt());

        if (m.getSharedPostId() != null) {
            dto.setSharedPost(buildSharedPostPreview(m.getSharedPostId()));
        }

        return dto;
    }

    private SharedPostPreviewDto buildSharedPostPreview(Integer postId) {
        Optional<Post> opt = postRepository.findById(postId);
        if (opt.isEmpty()) {
            SharedPostPreviewDto unavailable = new SharedPostPreviewDto();
            unavailable.setPostId(postId);
            unavailable.setUnavailable(true);
            unavailable.setCaption("This post is no longer available.");
            return unavailable;
        }

        Post p = opt.get();
        SharedPostPreviewDto preview = new SharedPostPreviewDto();
        preview.setPostId(p.getPostId());
        preview.setUnavailable(false);
        if (p.getUser() != null) {
            preview.setAuthorId(p.getUser().getUserId());
            preview.setAuthorUsername(p.getUser().getActualUsername());
            preview.setAuthorFullName(p.getUser().getFullName());
            String av = baseUrlService.fixUrl(p.getUser().getProfilePictureUrl());
            preview.setAuthorAvatar(av != null && !av.trim().isEmpty() ? av : DEFAULT_USER_AVATAR);
        }
        preview.setCaption(p.getContent());
        preview.setCreatedAt(p.getCreatedAt());
        preview.setLikesCount(likeRepository.countByTargetTypeAndTargetId(TargetType.post, p.getPostId()));

        if (p.getMediaList() != null && !p.getMediaList().isEmpty()) {
            PostMedia first = p.getMediaList().get(0);
            preview.setThumbnailUrl(baseUrlService.fixUrl(first.getMediaUrl()));
            preview.setMediaType(first.getMediaType() != null ? first.getMediaType() : "image/jpeg");
        }

        return preview;
    }
}
