package com.homework.web.app.service.impl;

import com.homework.model.entity.UserLearningStatDaily;
import com.homework.web.app.context.LoginUserHolder;
import com.homework.web.app.mapper.UserLearningStatDailyMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class LearningActivityServiceImplTest {

    @Mock
    private UserLearningStatDailyMapper userLearningStatDailyMapper;

    @InjectMocks
    private LearningActivityServiceImpl service;


    @BeforeEach
    void setUp(){
        LoginUserHolder.setUserId(7L);
    }

    @AfterEach
    void tearDown(){
        LoginUserHolder.removeUserId();
    }

    @Test
    void heartBeatDefaultResultTest(){

        LocalDateTime currentTime = LocalDateTime.now().minusMinutes(2);


        UserLearningStatDaily daily = new UserLearningStatDaily();
        daily.setUserId(7L);
        daily.setStudySeconds(100L);
        daily.setLastHeartbeatTime(currentTime);
        daily.setId(1L);
        daily.setStatDate(currentTime.toLocalDate());

        when(userLearningStatDailyMapper.selectOne(any())).thenReturn(daily);

        service.heartbeat(7L);
        assertEquals(220L, daily.getStudySeconds());
        assertNotNull(daily.getLastHeartbeatTime());

        verify(userLearningStatDailyMapper).updateById(daily);
    }
}
