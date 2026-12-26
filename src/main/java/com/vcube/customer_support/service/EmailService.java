package com.vcube.customer_support.service;

public interface EmailService {

    void sendPasswordResetEmail(String toEmail, String recipientName, String resetLink);
}
