package com.vcube.customer_support.service;

import java.util.List;

import com.vcube.customer_support.dto.AdminAssignmentHistoryRow;
import com.vcube.customer_support.dto.AssignmentRequest;
import com.vcube.customer_support.dto.AssignmentResponse;
import com.vcube.customer_support.dto.PagedResponse;

public interface AssignmentService {

    AssignmentResponse assignTicket(AssignmentRequest request);

    List<AssignmentResponse> getAllAssignments();

    PagedResponse<AdminAssignmentHistoryRow> getAssignmentsPaged(
            Integer agentId,
            String assignmentStatus,
            String ticketStatus,
            String priority,
            Integer categoryId,
            String search,
            int page,
            int size);

    AssignmentResponse getAssignmentById(Long id);

    List<AssignmentResponse> getAssignmentsByAgent(Integer agentId);

    void updateAssignmentStatus(Long id, String status);
}
