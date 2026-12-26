package com.vcube.customer_support.service;

import java.time.LocalDate;
import java.util.List;

import com.vcube.customer_support.dto.AgentClaimTicketResponse;
import com.vcube.customer_support.dto.AgentTicketSummaryResponse;
import com.vcube.customer_support.dto.AgentTicketWorkspaceResponse;
import com.vcube.customer_support.dto.AgentUnassignedTicketPreviewResponse;
import com.vcube.customer_support.dto.AgentUnassignedTicketResponse;
import com.vcube.customer_support.dto.ClassificationOverrideRequest;
import com.vcube.customer_support.dto.FeedbackRequest;
import com.vcube.customer_support.dto.PagedResponse;
import com.vcube.customer_support.dto.TicketRequest;
import com.vcube.customer_support.dto.TicketResponse;

public interface TicketService {

    TicketResponse createTicket(TicketRequest request);

    List<TicketResponse> getAllTickets();

    PagedResponse<TicketResponse> getTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            Integer assignedAgentId,
            Boolean unassignedOnly,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir);

    List<TicketResponse> getMyTickets();

    PagedResponse<TicketResponse> getMyTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir);

    PagedResponse<AgentTicketSummaryResponse> getAgentMyTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            Integer customerId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDirection);

    AgentTicketWorkspaceResponse getAgentTicketWorkspace(Long id);

    PagedResponse<AgentUnassignedTicketResponse> getAgentUnassignedTicketsPaged(
            String search,
            String status,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDirection);

    AgentClaimTicketResponse claimTicketForAgent(Long ticketId);

    AgentUnassignedTicketPreviewResponse getAgentUnassignedTicketPreview(Long ticketId);

    PagedResponse<TicketResponse> getUnassignedQueuePaged(
            String search,
            String priority,
            Integer categoryId,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir);

    TicketResponse getTicketById(Long id);

    List<TicketResponse> getTicketsByCustomer(Integer customerId);

    TicketResponse claimTicket(Long id);

    TicketResponse reassignTicket(Long id, Integer agentId);

    TicketResponse updateTicketStatus(Long id, String status);

    TicketResponse closeTicket(Long id);

    TicketResponse reopenTicket(Long id);

    TicketResponse updateTicketPriority(Long id, String priority);

    TicketResponse overrideClassification(Long id, ClassificationOverrideRequest request);

    TicketResponse submitFeedback(Long id, FeedbackRequest request);

    void deleteTicket(Long id);

    byte[] exportTicketsCsv(
            String search,
            String status,
            String priority,
            Integer categoryId,
            Integer assignedAgentId,
            Boolean unassignedOnly,
            LocalDate fromDate,
            LocalDate toDate,
            String sortBy,
            String sortDir);
}
