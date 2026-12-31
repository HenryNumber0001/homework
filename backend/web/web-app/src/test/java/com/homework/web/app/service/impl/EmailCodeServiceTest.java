package com.homework.web.app.service.impl;

import com.homework.common.encoder.VerifyCodeGenerator;
import com.homework.common.utils.TurnstileService;
import com.homework.model.entity.UserAuthIdentity;
import com.homework.web.app.dto.EmailSendDTO;
import com.homework.web.app.dto.EmailVerifyDTO;
import com.homework.web.app.mapper.UserAuthIdentityMapper;
import com.homework.web.app.service.EmailCodeSender;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.util.concurrent.TimeUnit;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;


@ExtendWith(MockitoExtension.class)
class EmailCodeServiceTest {

    @Mock
    private TurnstileService turnstileService;
    @Mock
    private UserAuthIdentityMapper userAuthIdentityMapper;
    @Mock
    private EmailCodeRateLimiter emailCodeRateLimiter;
    @Mock
    private StringRedisTemplate stringRedisTemplate;
    @Mock
    private VerifyCodeGenerator verifyCodeGenerator;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private EmailCodeSender emailCodeSender;
    @Mock
    private ValueOperations<String, String> valueOperations;
    @Mock
    private HashOperations<String, Object, Object> hashOperations;

    @InjectMocks
    private EmailCodeService service;

    public static final String EMAIL_VERIFY_CODE = "auth:email-code:";
    private static final int EMAIL_VERIFY_CODE_TTL_SEC = 5*60;
    public static final String EMAIL_SECURE_TICKET = "auth:secure-ticket:";
    private static final int EMAIL_SECURE_TICKET_TTL_SEC = 15*60;


    @Test
    void sendEmailCodeTest(){
        EmailSendDTO emailSendDTO = new EmailSendDTO();
        emailSendDTO.setEmail("test@example.com");
        emailSendDTO.setTurnstileToken("test_token");

        //Mockito 有一条规则:
        //如果一个方法的参数中使用了参数匹配器（Argument Matcher），那么该方法的所有参数都必须使用参数匹配器
        //因此你不能写 null，要写 isNull()
        when(turnstileService.verify(anyString(),isNull())).thenReturn(true);

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.setIfAbsent(anyString(),anyString(),anyLong(),any())).thenReturn(true);

        when(verifyCodeGenerator.generateVerifyCode()).thenReturn("test_code");
        when(passwordEncoder.encode("test_code")).thenReturn("test_code_hash");

        when(stringRedisTemplate.opsForHash()).thenReturn(hashOperations);


        service.sendEmailCode(emailSendDTO,null);

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(emailCodeRateLimiter).check(captor.capture(),isNull());
        String emailHash = captor.getValue();

        String redisKey = EMAIL_VERIFY_CODE + emailHash;

        verify(hashOperations).put(redisKey,"codeHash", "test_code_hash");
        verify(hashOperations).put(redisKey,"attempt", "0");

        verify(stringRedisTemplate).expire(redisKey,EMAIL_VERIFY_CODE_TTL_SEC, TimeUnit.SECONDS);

        verify(emailCodeSender).sendCode("test@example.com","test_code");

    }

    @Test
    void verifyEmailCodeTest(){
        EmailVerifyDTO emailVerifyDTO = new EmailVerifyDTO();
        emailVerifyDTO.setCode("test_code");
        emailVerifyDTO.setEmail("test@example.com");

        UserAuthIdentity userAuthIdentity = new UserAuthIdentity();

        when(stringRedisTemplate.opsForHash()).thenReturn(hashOperations);
        when(hashOperations.get(anyString(), anyString())).thenReturn("test_code_hash");
        when(passwordEncoder.matches(anyString(),anyString())).thenReturn(true);
        when(verifyCodeGenerator.generateSecureTicket()).thenReturn("test_ticket");
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);

        service.verifyEmailCode(emailVerifyDTO);

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(hashOperations).get(captor.capture(), eq("codeHash"));
        String redisKey = captor.getValue();

        verify(stringRedisTemplate).delete(redisKey);
        String secureTicket = EMAIL_SECURE_TICKET + "test_ticket";
        verify(valueOperations).set(secureTicket,"test@example.com",EMAIL_SECURE_TICKET_TTL_SEC,TimeUnit.SECONDS);

    }

}
