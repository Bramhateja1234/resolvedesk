package com.vcube.customer_support.controller;

import java.util.List;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.vcube.customer_support.dto.CommentRequest;
import com.vcube.customer_support.dto.CommentResponse;
import com.vcube.customer_support.service.CommentService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/comments")
public class CommentController {

    private final CommentService service;

    public CommentController(CommentService service) {
        this.service = service;
    }

    @PostMapping
    public CommentResponse addComment(@Valid @RequestBody CommentRequest request) {
        return service.addComment(request);
    }

    @GetMapping("/ticket/{ticketId}")
    public List<CommentResponse> getCommentsByTicket(@PathVariable Long ticketId) {
        return service.getCommentsByTicket(ticketId);
    }

    @DeleteMapping("/{id}")
    public String deleteComment(@PathVariable Long id) {
        service.deleteComment(id);
        return "Comment deleted successfully";
    }
}
