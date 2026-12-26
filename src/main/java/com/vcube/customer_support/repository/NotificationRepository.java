package com.vcube.customer_support.repository;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.vcube.customer_support.entity.Notification;

public interface NotificationRepository
        extends JpaRepository<Notification, Long>, JpaSpecificationExecutor<Notification> {

    long countByUser_UserId(Integer userId);

    long countByUser_UserIdAndReadTrue(Integer userId);

    long countByUser_UserIdAndReadFalse(Integer userId);

    long countByReadTrue();

    long countByReadFalse();

    List<Notification> findByUser_UserIdAndReadFalse(Integer userId);

    boolean existsByUser_UserIdAndTicket_TicketIdAndEventTypeAndTitleAndMessageAndCreatedAtAfter(
            Integer userId,
            Long ticketId,
            String eventType,
            String title,
            String message,
            LocalDateTime after);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Notification n WHERE n.user.userId = :userId")
    int deleteAllByUserId(@Param("userId") Integer userId);
}
