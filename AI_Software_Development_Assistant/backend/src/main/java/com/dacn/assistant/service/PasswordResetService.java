package com.dacn.assistant.service;

import com.dacn.assistant.model.Models.PasswordReset;
import com.dacn.assistant.repo.Repos;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;
import java.security.SecureRandom;
import java.time.*;
import java.util.Locale;

@Service
public class PasswordResetService {
  private final Repos.Users users;
  private final Repos.PasswordResets resets;
  private final PasswordEncoder passwords;
  private final ObjectProvider<JavaMailSender> sender;
  private final SecureRandom random=new SecureRandom();
  @Value("${app.mail-from:}") private String from;
  public PasswordResetService(Repos.Users users,Repos.PasswordResets resets,PasswordEncoder passwords,ObjectProvider<JavaMailSender> sender){
    this.users=users;this.resets=resets;this.passwords=passwords;this.sender=sender;
  }
  @Transactional
  public void request(String rawEmail){
    String email=EmailVerificationService.normalizeEmail(rawEmail);
    if(users.findByEmail(email).isEmpty())return; // No account enumeration
    Instant now=Instant.now();
    PasswordReset r=resets.lockByEmail(email).orElseGet(PasswordReset::new);
    if(r.lastSentAt!=null && r.lastSentAt.plusSeconds(60).isAfter(now))return;
    JavaMailSender mail=sender.getIfAvailable();
    if(mail==null || from==null || from.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"SMTP chưa được cấu hình");
    String otp=String.format(Locale.ROOT,"%06d",random.nextInt(1_000_000));
    r.email=email;r.otpHash=passwords.encode(otp);r.expiresAt=now.plusSeconds(600);r.lastSentAt=now;r.attempts=0;
    // Send before persisting the OTP so a mail failure cannot leave an unusable code.
    try{org.springframework.mail.SimpleMailMessage message=new org.springframework.mail.SimpleMailMessage();
      message.setFrom(from);message.setTo(email);message.setSubject("DevPilot AI - Ma dat lai mat khau");
      message.setText("Ma OTP dat lai mat khau cua ban: "+otp+"\nMa co hieu luc 10 phut. Khong chia se ma nay.");mail.send(message);
    }catch(Exception ex){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Không gửi được email OTP");}
    resets.save(r);
  }
  @Transactional(noRollbackFor=ResponseStatusException.class)
  public void confirm(String rawEmail,String otp,String password){
    String email=EmailVerificationService.normalizeEmail(rawEmail);
    EmailVerificationService.validatePassword(password);
    if(otp==null || !otp.matches("[0-9]{6}"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"OTP không hợp lệ");
    PasswordReset r=resets.lockByEmail(email).orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"OTP không hợp lệ hoặc đã hết hạn"));
    if(!r.expiresAt.isAfter(Instant.now()) || r.attempts>=5)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"OTP không hợp lệ hoặc đã hết hạn");
    if(!passwords.matches(otp,r.otpHash)){r.attempts++;resets.save(r);throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"OTP không hợp lệ");}
    var user=users.findByEmail(email).orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"Không thể đặt lại mật khẩu"));
    user.passwordHash=passwords.encode(password);users.save(user);resets.delete(r);
  }
}
