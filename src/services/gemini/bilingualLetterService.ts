import { z } from 'zod';
import type {
  BilingualLanguageCode,
  BilingualLetterTranslation,
  ParentLetterDraft,
} from '../../types/growthLog';
import { createGeminiClient, GROWTH_LOG_MODEL } from './geminiClient';
import { STUDENT_NAME_PLACEHOLDER } from '../privacy/learnerAnonymizer';

export const BILINGUAL_LANGUAGES: Record<
  BilingualLanguageCode,
  { label: string; nativeName: string; greetingTemplate: string; tipHeader: string }
> = {
  vi: {
    label: '베트남어 (Tiếng Việt)',
    nativeName: 'Tiếng Việt',
    greetingTemplate: `Kính gửi quý phụ huynh em ${STUDENT_NAME_PLACEHOLDER},`,
    tipHeader: 'Mẹo khích lệ 5 phút mỗi ngày tại nhà',
  },
  'zh-CN': {
    label: '중국어 간체 (简体中文)',
    nativeName: '简体中文',
    greetingTemplate: `尊敬的${STUDENT_NAME_PLACEHOLDER}同学家长，您好！`,
    tipHeader: '家庭每日5分钟鼓励小贴士',
  },
  en: {
    label: '영어 (English)',
    nativeName: 'English',
    greetingTemplate: `Dear Parents/Guardians of ${STUDENT_NAME_PLACEHOLDER},`,
    tipHeader: '5-Minute Home Encouragement Tip',
  },
  ja: {
    label: '일본어 (日本語)',
    nativeName: '日本語',
    greetingTemplate: `${STUDENT_NAME_PLACEHOLDER}さんの保護者の皆様へ`,
    tipHeader: 'ご家庭でできる1日5分の応援ヒント',
  },
  ru: {
    label: '러시아어 (Русский)',
    nativeName: 'Русский',
    greetingTemplate: `Уважаемые родители ученика(цы) ${STUDENT_NAME_PLACEHOLDER}!`,
    tipHeader: 'Совет для 5-минутной поддержки дома',
  },
  mn: {
    label: '몽골어 (Монгол)',
    nativeName: 'Монгол хэл',
    greetingTemplate: `${STUDENT_NAME_PLACEHOLDER} сурагчийн эрхэм эцэг эх танаа,`,
    tipHeader: 'Гэртээ өдөрт 5 минут урамшуулах зөвлөмж',
  },
  tl: {
    label: '필리핀어 (Tagalog)',
    nativeName: 'Tagalog',
    greetingTemplate: `Mahal na mga magulang ni ${STUDENT_NAME_PLACEHOLDER},`,
    tipHeader: '5-Minutong Tip sa Pagsuporta sa Tahanan',
  },
};

const translationZodSchema = z.object({
  greeting: z.string().min(1),
  openingMessage: z.string().min(1),
  observedMoments: z.array(z.string().min(1)).min(1),
  semesterProgressSummary: z.string().min(1),
  homeEncouragementTip: z.string().min(1),
  closingMessage: z.string().min(1),
});

const translationJsonSchema = {
  type: 'object',
  properties: {
    greeting: { type: 'string' },
    openingMessage: { type: 'string' },
    observedMoments: { type: 'array', items: { type: 'string' } },
    semesterProgressSummary: { type: 'string' },
    homeEncouragementTip: { type: 'string' },
    closingMessage: { type: 'string' },
  },
  required: [
    'greeting',
    'openingMessage',
    'observedMoments',
    'semesterProgressSummary',
    'homeEncouragementTip',
    'closingMessage',
  ],
} as const;

function ensurePlaceholder(text: string, fallbackPrefix: string): string {
  return text.includes(STUDENT_NAME_PLACEHOLDER) ? text : `${fallbackPrefix} ${text}`;
}

/**
 * 다문화 가정 보호자를 위한 이중언어 성장 편지 번역 서비스
 * - Strict Zero-PII: {{STUDENT_NAME}} 플레이스홀더를 그대로 유지한 채 번역 (실명 미전송, store: false)
 * - API 키 미설정 시 오프라인 기본 다국어 안내 프레임 제공
 */
export async function translateParentLetterBilingual(params: {
  apiKey?: string;
  letter: ParentLetterDraft;
  languageCode: BilingualLanguageCode;
}): Promise<BilingualLetterTranslation> {
  const { apiKey, letter, languageCode } = params;
  const meta = BILINGUAL_LANGUAGES[languageCode];

  if (!apiKey?.trim()) {
    return buildOfflineBilingualFallback(letter, languageCode);
  }

  const ai = createGeminiClient(apiKey);
  const prompt = `다음은 대한민국 학교 교사가 학부모님께 보내는 강점 중심 기초학력 성장 편지입니다.
이를 '${meta.label}'(${meta.nativeName})로 따뜻하고 정중하며 이해하기 쉽게 번역해 주세요.

[절대 규칙]
1. 원문의 ${STUDENT_NAME_PLACEHOLDER} 플레이스홀더는 단 한 글자도 바꾸지 말고 그대로 유지하세요.
2. 낙인적이거나 부정적인 어휘를 절대 사용하지 말고, 학생의 노력과 성장을 응원하는 따뜻한 교사의 어조를 유지하세요.
3. 지정된 JSON 스키마에 맞춰 각 필드를 정확히 번역하세요.

[원문 JSON]
${JSON.stringify(
  {
    greeting: letter.greeting,
    openingMessage: letter.openingMessage,
    observedMoments: letter.observedMoments,
    semesterProgressSummary: letter.semesterProgressSummary,
    homeEncouragementTip: letter.homeEncouragementTip,
    closingMessage: letter.closingMessage,
  },
  null,
  2,
)}`;

  const interaction = await ai.interactions.create({
    model: GROWTH_LOG_MODEL,
    input: prompt,
    system_instruction:
      'You are a warm, respectful multicultural school-family translator. Preserve {{STUDENT_NAME}} verbatim and keep a strictly strength-based, encouraging tone.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: translationJsonSchema as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const rawText = (interaction.output_text ?? '').trim();
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = translationZodSchema.parse(JSON.parse(cleaned));

  return {
    languageCode,
    languageLabel: meta.label,
    greeting: ensurePlaceholder(parsed.greeting, meta.greetingTemplate),
    openingMessage: parsed.openingMessage,
    observedMoments: parsed.observedMoments,
    semesterProgressSummary: parsed.semesterProgressSummary,
    homeEncouragementTip: parsed.homeEncouragementTip,
    closingMessage: parsed.closingMessage,
    translatedByModel: GROWTH_LOG_MODEL,
  };
}

function buildOfflineBilingualFallback(
  letter: ParentLetterDraft,
  languageCode: BilingualLanguageCode,
): BilingualLetterTranslation {
  const meta = BILINGUAL_LANGUAGES[languageCode];
  const templates: Record<
    BilingualLanguageCode,
    { opening: string; progress: string; tip: string; closing: string }
  > = {
    vi: {
      opening: `Cảm ơn gia đình đã luôn đồng hành cùng em ${STUDENT_NAME_PLACEHOLDER} trong học kỳ vừa qua. Em đã tham gia rất chăm chỉ và cho thấy nhiều tiến bộ đáng khen ngợi.`,
      progress: `So với đầu học kỳ, em ${STUDENT_NAME_PLACEHOLDER} đã tự tin hơn và chủ động hoàn thành các bài tập cơ bản rất tốt.`,
      tip: `Mỗi ngày dành 5 phút hỏi em về điều em tự làm tốt hôm nay và dành lời khen ấm áp cho sự cố gắng của em.`,
      closing: `Nhà trường sẽ luôn đồng hành và ủng hộ sự phát triển của em ${STUDENT_NAME_PLACEHOLDER}. Chúc gia đình luôn mạnh khỏe và hạnh phúc!`,
    },
    'zh-CN': {
      opening: `感谢您本学期对${STUDENT_NAME_PLACEHOLDER}同学学习的关心与支持。孩子在基础学力课堂上非常认真，展现出了令人欣喜的成长。`,
      progress: `与学期初相比，${STUDENT_NAME_PLACEHOLDER}同学变得更加自信，能够主动检查并完成学习任务。`,
      tip: `每天在家花5分钟，请孩子分享今天自己独立完成的一件事，并具体表扬孩子的努力过程。`,
      closing: `学校将继续温暖地支持${STUDENT_NAME_PLACEHOLDER}同学的每一步成长，祝您阖家健康幸福！`,
    },
    en: {
      opening: `Thank you for supporting ${STUDENT_NAME_PLACEHOLDER} throughout this semester. It has been a joy watching steady effort and genuine growth every week.`,
      progress: `Compared to the beginning of the term, ${STUDENT_NAME_PLACEHOLDER} now approaches tasks with stronger confidence and independent self-checking habits.`,
      tip: `Spend 5 warm minutes each day asking what ${STUDENT_NAME_PLACEHOLDER} solved independently today, and praise the effort behind the progress.`,
      closing: `We will continue cheering for ${STUDENT_NAME_PLACEHOLDER}'s bright learning journey next semester. Wishing your family warmth and health!`,
    },
    ja: {
      opening: `今学期も${STUDENT_NAME_PLACEHOLDER}さんの学びを温かく支えてくださりありがとうございます。毎週の学習に前向きに取り組み、確かな成長を見せてくれました。`,
      progress: `学期初めと比べて自信が大きく育ち、自分で確かめながら最後まで取り組む力が身についています。`,
      tip: `ご家庭でも1日5分「今日自分でできたこと」を優しく聞き、取り組んだ過程をぜひ褒めてあげてください。`,
      closing: `これからも${STUDENT_NAME_PLACEHOLDER}さんの歩みを学校全体で応援してまいります。ご家族の皆様のご健康をお祈りいたします。`,
    },
    ru: {
      opening: `Благодарим вас за поддержку ученика(цы) ${STUDENT_NAME_PLACEHOLDER} в этом семестре. Мы рады видеть искреннее старание и уверенный прогресс каждую неделю.`,
      progress: `По сравнению с началом семестра ${STUDENT_NAME_PLACEHOLDER} проявляет больше уверенности и самостоятельности при выполнении заданий.`,
      tip: `Уделяйте 5 минут в день, чтобы спросить, что сегодня удалось сделать самостоятельно, и похвалите за усердие.`,
      closing: `Школа продолжит бережно поддерживать успехи ${STUDENT_NAME_PLACEHOLDER}. Желаем вашей семье здоровья и благополучия!`,
    },
    mn: {
      opening: `Энэ улиралд ${STUDENT_NAME_PLACEHOLDER} сурагчийг дэмжиж хамтран ажилласан та бүхэнд баярлалаа. Долоо хоног бүр хичээнгүйлэн оролцож, сайхан ахиц гаргалаа.`,
      progress: `Улирлын эхэнтэй харьцуулахад өөртөө итгэх итгэл нэмэгдэж, даалгавраа бие даан шалгаж гүйцэтгэх чадвар сайжирсан.`,
      tip: `Өдөрт 5 минут өнөөдөр өөрөө хийж чадсан нэг зүйлийг нь асууж, хичээл зүтгэлийг нь халуун дотноор магтаж урамшуулаарай.`,
      closing: `Сургууль цаашид ч ${STUDENT_NAME_PLACEHOLDER} сурагчийн өсөлт хөгжлийг үргэлж дэмжих болно. Танай гэр бүлд эрүүл энх, аз жаргал хүсье!`,
    },
    tl: {
      opening: `Maraming salamat sa inyong suporta kay ${STUDENT_NAME_PLACEHOLDER} ngayong semestre. Masaya naming nasaksihan ang kanyang patuloy na pagsisikap at pag-unlad bawat linggo.`,
      progress: `Kumpara sa simula ng semestre, mas may kumpiyansa na si ${STUDENT_NAME_PLACEHOLDER} at marunong nang suriin ang sariling gawain.`,
      tip: `Maglaan ng 5 minuto araw-araw upang itanong ang nagawa niya nang mag-isa at purihin ang kanyang pagsisikap.`,
      closing: `Patuloy na susuportahan ng paaralan ang masayang pagkatuto ni ${STUDENT_NAME_PLACEHOLDER}. Hangad namin ang kalusugan at saya ng inyong pamilya!`,
    },
  };

  const t = templates[languageCode];
  return {
    languageCode,
    languageLabel: meta.label,
    greeting: meta.greetingTemplate,
    openingMessage: t.opening,
    observedMoments: letter.observedMoments.map(
      (kr, idx) => `[${meta.nativeName} · #${idx + 1}] ${kr}`,
    ),
    semesterProgressSummary: t.progress,
    homeEncouragementTip: `${meta.tipHeader}: ${t.tip}`,
    closingMessage: t.closing,
    translatedByModel: '오프라인 다국어 안내 템플릿 (API 키 연결 시 전문 번역)',
  };
}
