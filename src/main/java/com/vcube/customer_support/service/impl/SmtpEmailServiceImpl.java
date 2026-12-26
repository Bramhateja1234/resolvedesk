package com.vcube.customer_support.service.impl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import com.vcube.customer_support.service.EmailService;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

@Service
public class SmtpEmailServiceImpl implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailServiceImpl.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String smtpHost;
    private final String fromAddress;

    public SmtpEmailServiceImpl(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String smtpHost,
            @Value("${app.mail.from:no-reply@customersupport.local}") String fromAddress) {
        this.mailSenderProvider = mailSenderProvider;
        this.smtpHost = smtpHost == null ? "" : smtpHost.trim();
        this.fromAddress = fromAddress;
    }

    @Override
    public void sendPasswordResetEmail(String toEmail, String recipientName, String resetLink) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null || smtpHost.isEmpty()) {
            log.info("SMTP is not configured; skipping password reset email dispatch");
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(fromAddress);
            helper.setTo(toEmail);
            helper.setSubject("Reset Your Customer Support Password");
            helper.setText(buildHtmlBody(recipientName, resetLink), true);
            mailSender.send(message);
            log.info("Password reset email dispatched");
        } catch (MailException | MessagingException ex) {
            // Do not leak reset link, token, or SMTP credentials in logs or API responses.
            log.warn("Password reset email delivery failed: {}", ex.getClass().getSimpleName());
        }
    }

    private String buildHtmlBody(String recipientName, String resetLink) {
        String safeName = HtmlUtils.htmlEscape(recipientName != null && !recipientName.isBlank() ? recipientName : "there");
        String safeLink = HtmlUtils.htmlEscape(resetLink);

        return """
                <!DOCTYPE html>
                <html lang="en">
                <body style="font-family: Arial, sans-serif; background:#f5f7fb; padding:24px; color:#18243d;">
                  <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e5eaf2; border-radius:12px; padding:28px;">
                    <h2 style="margin-top:0; color:#18243d;">Password Reset Request</h2>
                    <p>Hello %s,</p>
                    <p>We received a request to reset the password for your Customer Support account. This link expires in 30 minutes and can only be used once.</p>
                    <p style="margin:24px 0;">
                      <a href="%s" style="background:#4d74ff; color:#ffffff; text-decoration:none; padding:12px 20px; border-radius:8px; font-weight:bold; display:inline-block;">
                        Reset Password
                      </a>
                    </p>
                    <p style="font-size:13px; color:#6d778a;">If you did not request a password reset, you can safely ignore this email.</p>
                  </div>
                </body>
                </html>
                """.formatted(safeName, safeLink);
    }
}
