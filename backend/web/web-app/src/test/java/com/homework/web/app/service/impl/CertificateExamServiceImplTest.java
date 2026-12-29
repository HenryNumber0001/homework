package com.homework.web.app.service.impl;

import com.homework.common.storage.CosReadUrlSigner;
import com.homework.model.entity.CertificateExamAnswer;
import com.homework.model.entity.CertificateExamSession;
import com.homework.model.entity.CertificateQuestionInfo;
import com.homework.model.entity.UserFavoriteQuestion;
import com.homework.model.enums.*;
import com.homework.web.app.context.LoginUserHolder;
import com.homework.web.app.dto.CertificateExamAnswerDTO;
import com.homework.web.app.mapper.*;
import com.homework.web.app.service.MembershipAccessService;
import com.homework.web.app.service.MembershipAccessSnapshot;
import com.homework.web.app.service.PublishedQuestionBankAccessService;
import com.homework.web.app.vo.CertificateExamQuestionVO;
import com.homework.web.app.vo.CertificateExamVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class CertificateExamServiceImplTest {
    @Mock
    private CertificateExamSessionMapper certificateExamSessionMapper;

    @Mock
    private CertificateExamAnswerMapper certificateExamAnswerMapper;

    @Mock
    private CertificateQuestionInfoMapper certificateQuestionInfoMapper;

    @Mock
    private CertificateExamLockMapper certificateExamLockMapper;

    @Mock
    private UserFavoriteQuestionMapper userFavoriteQuestionMapper;

    @Mock
    private MembershipAccessService membershipAccessService;

    @Mock
    private PublishedQuestionBankAccessService publishedQuestionBankAccessService;

    @Mock
    private CosReadUrlSigner readUrlSigner;

    @InjectMocks
    private CertificateExamServiceImpl service;

    private final MembershipAccessSnapshot membershipAccessSnapshot = new MembershipAccessSnapshot(MembershipStatus.PREMIUM_PLUS, MembershipType.PREMIUM_PLUS,null,null);

    @BeforeEach
    void setUp(){
        LoginUserHolder.setUserId(7L);
    }

    @AfterEach
    void tearDown(){ //测试结束后应该清理，避免影响同一线程执行的其他测试
        LoginUserHolder.removeUserId();
    }

    @Test
    void startOrResumeTest(){
        when(membershipAccessService.requireActiveMembership(7L)).thenReturn(membershipAccessSnapshot);
        when(certificateExamLockMapper.lockUserBank(7L,11L)).thenReturn(99L);

        LocalDateTime localDateTime = LocalDateTime.now().plusHours(1);
        CertificateExamSession activeSession = new CertificateExamSession();
        activeSession.setId(101L);
        activeSession.setUserId(7L);
        activeSession.setBankId(11L);
        activeSession.setStatus(ExamSessionStatus.IN_PROGRESS);
        activeSession.setExpiresAt(localDateTime);
        activeSession.setQuestionOrder(List.of(22L));
        when(certificateExamSessionMapper.selectOne(any())).thenReturn(activeSession);


        CertificateQuestionInfo info = new CertificateQuestionInfo();
        info.setId(22L);
        info.setBankId(11L);
        info.setQuestionType(QuestionInfoQuestionType.SINGLE_CHOICE);
        info.setStatus(QuestionInfoStatus.PUBLISHED);
        info.setImageObjectKey("questions/java-concurrency.png");
        info.setTitle("Java");
        info.setOptions(List.of("A","B","C"));
        when(certificateQuestionInfoMapper.selectList(any())).thenReturn(List.of(info));

        CertificateExamAnswer answer = new CertificateExamAnswer();
        answer.setQuestionId(22L);
        answer.setId(99L);
        answer.setUserId(7L);
        answer.setChosenOptions(List.of("A"));

        when(certificateExamAnswerMapper.selectList(any())).thenReturn(List.of(answer));
        when(readUrlSigner.sign("questions/java-concurrency.png"))
                .thenReturn("https://cos.example.com/questions/java-concurrency.png?signed=true");

        UserFavoriteQuestion favoriteQuestion = new UserFavoriteQuestion();
        favoriteQuestion.setQuestionId(22L);
        favoriteQuestion.setUserId(7L);
        favoriteQuestion.setBankId(11L);
        when(userFavoriteQuestionMapper.selectList(any())).thenReturn(List.of(favoriteQuestion));


        CertificateExamVO result = service.startOrResume(11L);

        assertEquals(101L,result.getSessionId());
        assertEquals(11L,result.getBankId());
        assertEquals(localDateTime,result.getExpiresAt());
        assertEquals(ExamSessionStatus.IN_PROGRESS,result.getStatus());

        List<CertificateExamQuestionVO> questions = result.getQuestions();
        assertEquals(1,questions.size()); //记得断言题目数量
        CertificateExamQuestionVO certificateExamQuestionVO = questions.get(0);
        assertEquals(22L,certificateExamQuestionVO.getQuestionId());
        assertEquals("Java",certificateExamQuestionVO.getTitle());
        assertEquals(List.of("A","B","C"),certificateExamQuestionVO.getOptions());
        assertEquals("https://cos.example.com/questions/java-concurrency.png?signed=true",certificateExamQuestionVO.getImageUrl());
        assertEquals(List.of("A"),certificateExamQuestionVO.getChosenOptions());
        assertTrue(certificateExamQuestionVO.getIsFavorite());
        assertTrue(certificateExamQuestionVO.getAnswered());

        /**
         * 关于 verify() 的用法，说几句：
         * 其实下面三个方法全部都有返回值
         * 只不过，第1和3的返回值，对于方法的运行结果，是辅助作用，且不会被其他方法或者变量使用
         * 比如：一次浏览量统计失败，就会导致整个事务回滚，用户无法进入考试。这通常不值得。
         * 所以，通常这种辅助方法，不设置返回值，以免影响主业务运行结果
         *
         * 因此，对于这类方法，关注重点是 检测它们的方法和参数是否正确运行，而不是去校验它们的返回值
         * 所以用 verify() 进行校验，而不是 stub
         */
        verify(certificateExamLockMapper).ensureLockRow(7L,11L);
        verify(certificateExamLockMapper).lockUserBank(7L,11L);
        verify(certificateQuestionInfoMapper).certificateViewCount(11L);
        verify(certificateExamSessionMapper,never()).insert(any(CertificateExamSession.class));

    }

    @Test
    void getSessionTest(){
        LocalDateTime expiredTime = LocalDateTime.now().minusHours(1);

        CertificateExamSession session = new CertificateExamSession();
        session.setId(101L);
        session.setUserId(7L);
        session.setBankId(11L);
        session.setStatus(ExamSessionStatus.IN_PROGRESS);
        session.setExpiresAt(expiredTime);
        session.setQuestionOrder(List.of(22L,23L));
        when(certificateExamSessionMapper.selectOne(any())).thenReturn(session);

        CertificateQuestionInfo info1 = new CertificateQuestionInfo();
        info1.setId(22L);
        info1.setBankId(11L);
        info1.setQuestionType(QuestionInfoQuestionType.SINGLE_CHOICE);
        info1.setStatus(QuestionInfoStatus.PUBLISHED);
        info1.setImageObjectKey("questions/java-concurrency.png");
        info1.setTitle("Java");
        info1.setCorrectAnswer(List.of("A"));
        info1.setOptions(List.of("A","B","C"));

        CertificateQuestionInfo info2 = new CertificateQuestionInfo();
        info2.setId(23L);
        info2.setBankId(11L);
        info2.setQuestionType(QuestionInfoQuestionType.SINGLE_CHOICE);
        info2.setStatus(QuestionInfoStatus.PUBLISHED);
        info2.setImageObjectKey("questions/java-concurrency.png");
        info2.setTitle("Python");
        info2.setCorrectAnswer(List.of("B"));
        info2.setOptions(List.of("A","B","C"));

        when(certificateQuestionInfoMapper.selectList(any())).thenReturn(List.of(info1,info2));

        //我只是准备了2道题，但是我实际上只答了一道题，另一道题就是
        CertificateExamAnswer answer = new CertificateExamAnswer();
        answer.setQuestionId(22L);
        answer.setId(99L);
        answer.setUserId(7L);
        answer.setChosenOptions(List.of("A"));

        when(certificateExamAnswerMapper.selectList(any())).thenReturn(List.of(answer));

        when(readUrlSigner.sign("questions/java-concurrency.png"))
                .thenReturn("https://cos.example.com/questions/java-concurrency.png?signed=true");


        CertificateExamVO result = service.getSession(101L);
        List<CertificateExamQuestionVO> questions = result.getQuestions();
        assertEquals(2,questions.size());
        CertificateExamQuestionVO certificateExamQuestionVO = questions.get(0);
        assertEquals(22L,certificateExamQuestionVO.getQuestionId());
        assertEquals("Java",certificateExamQuestionVO.getTitle());
        assertEquals(List.of("A","B","C"),certificateExamQuestionVO.getOptions());
        assertEquals("https://cos.example.com/questions/java-concurrency.png?signed=true",certificateExamQuestionVO.getImageUrl());
        assertEquals(List.of("A"),certificateExamQuestionVO.getChosenOptions());
        assertTrue(certificateExamQuestionVO.getAnswered());

        CertificateExamQuestionVO vo = questions.get(1);
        assertEquals(23L,vo.getQuestionId());
        assertEquals("Python",vo.getTitle());
        assertEquals(List.of("A","B","C"),vo.getOptions());
        assertEquals("https://cos.example.com/questions/java-concurrency.png?signed=true",vo.getImageUrl());
        assertNull(vo.getChosenOptions());
        assertNull(vo.getAnswered()); //如果没答这道题，就不是false了，而是 null啊。只有答了，才分对错

        assertEquals(101L,result.getSessionId());
        assertEquals(11L,result.getBankId());
        assertEquals(expiredTime,result.getExpiresAt());
        assertEquals(ExamSessionStatus.EXPIRED,result.getStatus());

        verify(membershipAccessService).requireActiveMembership(7L);
    }

    @Test
    void saveAnswerTest(){
        when(membershipAccessService.requireActiveMembership(7L)).thenReturn(membershipAccessSnapshot);
        LocalDateTime expiredTime = LocalDateTime.now().plusHours(1);

        CertificateExamAnswerDTO dto = new CertificateExamAnswerDTO();
        dto.setQuestionId(22L);
        dto.setChosenOptions(List.of("A"));
        dto.setSessionId(101L);

        CertificateExamSession session = new CertificateExamSession();
        session.setId(101L);
        session.setBankId(11L);
        session.setUserId(7L);
        session.setStatus(ExamSessionStatus.IN_PROGRESS);
        session.setExpiresAt(expiredTime);
        session.setQuestionOrder(List.of(22L));

        CertificateQuestionInfo info = new CertificateQuestionInfo();
        info.setId(22L);
        info.setBankId(11L);
        info.setQuestionType(QuestionInfoQuestionType.SINGLE_CHOICE);
        info.setOptions(List.of("A","B","C"));

        CertificateExamAnswer savedAnswer = new CertificateExamAnswer();
        savedAnswer.setId(99L);
        savedAnswer.setQuestionId(22L);
        savedAnswer.setUserId(7L);
        savedAnswer.setSessionId(101L);
        savedAnswer.setChosenOptions(List.of("B"));

        when(certificateExamSessionMapper.selectOne(any())).thenReturn(session);
        when(certificateQuestionInfoMapper.selectById(anyLong())).thenReturn(info);
        when(certificateExamAnswerMapper.selectOne(any())).thenReturn(savedAnswer);

        service.saveAnswer(dto);
        assertEquals(List.of("A"),savedAnswer.getChosenOptions());
        assertNotNull(savedAnswer.getAnsweredAt());

        verify(membershipAccessService).requireActiveMembership(7L);
        verify(certificateQuestionInfoMapper).selectById(22L);
        verify(certificateExamAnswerMapper).updateById(savedAnswer);

        /**
         * 这里讲一下：
         * 单元测试，并不是只能校验 Mockito 之后的依赖，这是完全错误的理解
         * 单元测试，可以测试任何代码，包括 java 程序自己执行的，也包括 Mockito 注入的依赖
         * 但为什么会给你一种，只校验 Mockito 注入的依赖的错觉呢？
         * 是因为 单元测试 的核心，是 只测试 结果，不测试 过程，所以诸多过程代码就被忽略了
         * 而结果层的代码，往往都是跟 mybatis 有关的，所以才让你有这种误解
         * 你比如第 262和263行代码，就是完全的和 mapper 没有关系，但是也被校验了，因为它们是结果数据，而单元测试验证的就是结果
         * 262和263也侧面说明了：为什么 saveAnswer 是一个无返回值的方法，但是却可以 assertEquals 的原因
         * 因为我们验证的不是返回值，而是测试结果
         * 那么对于无返回值的方法，它也一定是在方法结尾有一个最终的执行结果的，比如插入或更新，那么就去验证这个插入或更新
         * 针对我们目前这个测试分支，验证的就是在 update情况下，被update的属性是否有既定的变化，比如 savedAnswer.setChosenOptions(chosenOptionsList)
         *
         * 所以为什么要写下面这行代码，不是因为它是 Mockito 注入的依赖，而是因为它是结果数据
         * 我们要校验的是，当java执行了A分支，就不会执行B分支
         */
        verify(certificateExamAnswerMapper,never()).insert(any(CertificateExamAnswer.class));

        /**
         * 对于 java自己执行的代码（非 Mockito 注入的依赖），依然是可以进行校验的，只要它是结果层代码
         * 下面举一个 抛异常的 if条件判断分支 的例子
         *
         * when(certificateQuestionInfoMapper.selectById()).thenReturn(null)
         * assertThrows(HomeworkException.class, () -> service.saveAnswer(dto));
         *
         * 这里你先构建一个 返回值null，然后断言接下来因为 questionInfo = null，因此 结果层的代码 mapper.insert 和 mapper.updateById 都不会执行
         * verify(certificateExamAnswerMapper,never()).insert(any(CertificateExamAnswer.class));
         * verify(certificateExamAnswerMapper,never()).updateById(any(CertificateExamAnswer.class));
         *
         * 第288行的断言，并没有在断言 Mockito 注入的依赖，而是在断言一个普通的java条件判断会抛出异常
         * 这也验证了我们最开始说的话，单元测试并不是只针对 Mockito 注入的依赖，而是针对一切结果层数据
         * 如果我们需要验证异常抛出，那么if条件判断也当然可以被断言
         * 如果我们需要验证if(savedAnswer == null)分支，我们肯定是要验证它的结果，也就是certificateExamAnswerMapper.insert(newAnswer)，而不是 if条件
         */

    }
}
