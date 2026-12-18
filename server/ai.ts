import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import type {
  MicroLesson,
  PracticeTrack,
  QuizQuestionStored,
  Syllabus,
  SyllabusTopic,
} from '../shared/types';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets to enable AI-generated syllabi, quizzes, and micro-lessons.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeJsonError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
    return 'Gemini API key was rejected. Please verify your key in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
    return 'AI request quota reached right now. Please wait a moment and try again.';
  }
  return message || 'AI generation failed. Please try again.';
}

export async function parseSyllabusWithAI(params: {
  courseCode: string;
  title: string;
  university: string;
  branch: string;
  semester: number;
  rawText?: string;
  fileMimeType?: string;
  fileBase64?: string;
}): Promise<SyllabusTopic[]> {
  const ai = getAiClient();
  const prompt = `Parse this university engineering course syllabus into 5 to 10 structured, sequential learning topics ordered from foundational to advanced.
Course: ${params.courseCode} — ${params.title} (${params.university}, Semester ${params.semester}, ${params.branch}).
For each topic:
- Provide a clean slug id (lowercase letters, digits, hyphens only).
- Assign unitNumber (1..5) and unitTitle matching the syllabus.
- Write a crisp 1-sentence summary.
- Assign estimatedMinutes between 30 and 75.
- Assign examWeight: "High", "Medium", or "Low".
- Assign track: "exam" (mostly theory/proofs/university exam), "dsa" (mostly coding interviews/problem solving), or "both".
- Set prerequisites strictly to ids of earlier topics in your list (empty array for foundational topics).
- List 3-4 concise keyConcepts.`;

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (params.fileBase64 && params.fileMimeType) {
    if (params.fileMimeType.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        mime_type: params.fileMimeType,
        data: params.fileBase64,
      });
    } else {
      inputBlocks.push({
        type: 'document',
        mime_type: params.fileMimeType,
        data: params.fileBase64,
      });
    }
  }

  inputBlocks.push({
    type: 'text',
    text: params.rawText ? `${prompt}\n\nSyllabus Text:\n${params.rawText.slice(0, 18000)}` : prompt,
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks,
      system_instruction:
        'You are a university curriculum architect specializing in Indian engineering universities (such as RGPV) and software engineering interview prep. Stay strictly faithful to the provided syllabus.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            topics: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  unitNumber: { type: 'integer' },
                  unitTitle: { type: 'string' },
                  title: { type: 'string' },
                  summary: { type: 'string' },
                  estimatedMinutes: { type: 'integer' },
                  examWeight: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                  track: { type: 'string', enum: ['exam', 'dsa', 'both'] },
                  prerequisites: { type: 'array', items: { type: 'string' } },
                  keyConcepts: { type: 'array', items: { type: 'string' } },
                },
                required: [
                  'id',
                  'unitNumber',
                  'unitTitle',
                  'title',
                  'summary',
                  'estimatedMinutes',
                  'examWeight',
                  'track',
                  'prerequisites',
                  'keyConcepts',
                ],
              },
            },
          },
          required: ['topics'],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      throw new Error('The AI did not return structured syllabus topics.');
    }
    const parsed = JSON.parse(jsonText) as { topics: SyllabusTopic[] };
    const seenIds = new Set<string>();
    const topics: SyllabusTopic[] = [];
    for (const raw of (parsed.topics || []).slice(0, 12)) {
      const slug =
        String(raw.id || raw.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40) || `topic-${topics.length + 1}`;
      const id = seenIds.has(slug) ? `${slug}-${topics.length + 1}` : slug;
      const validPrereqs = (raw.prerequisites || []).filter((p) => seenIds.has(p));
      seenIds.add(id);
      topics.push({
        id,
        unitNumber: Math.max(1, Math.min(8, Number(raw.unitNumber) || 1)),
        unitTitle: String(raw.unitTitle || `Unit ${raw.unitNumber || 1}`).slice(0, 80),
        title: String(raw.title || 'Untitled Topic').slice(0, 100),
        summary: String(raw.summary || '').slice(0, 260),
        estimatedMinutes: Math.max(20, Math.min(120, Number(raw.estimatedMinutes) || 45)),
        examWeight:
          raw.examWeight === 'High' || raw.examWeight === 'Low' ? raw.examWeight : 'Medium',
        track: raw.track === 'exam' || raw.track === 'dsa' ? raw.track : 'both',
        prerequisites: validPrereqs,
        keyConcepts: (raw.keyConcepts || []).slice(0, 5).map((c) => String(c).slice(0, 50)),
      });
    }
    if (topics.length === 0) {
      throw new Error('Could not extract topics from the provided syllabus. Please include unit titles and topic lines.');
    }
    return topics;
  } catch (err) {
    throw new Error(normalizeJsonError(err));
  }
}

export async function generateDiagnosticQuizWithAI(params: {
  syllabus: Syllabus;
  targetTopics: SyllabusTopic[];
  questionCount: number;
}): Promise<QuizQuestionStored[]> {
  const ai = getAiClient();
  const topicList = params.targetTopics
    .map(
      (t) =>
        `- id="${t.id}" | Unit ${t.unitNumber}: ${t.title} | Track: ${t.track} | Concepts: ${t.keyConcepts.join(', ')}`,
    )
    .join('\n');

  const prompt = `Generate exactly ${params.questionCount} multiple-choice adaptive diagnostic questions strictly locked to the syllabus topics below.
Course: ${params.syllabus.code} — ${params.syllabus.title} (${params.syllabus.university}, Sem ${params.syllabus.semester}).

Target Topics:
${topicList}

Rules:
- Distribute questions evenly across the target topics.
- Mix conceptual university exam questions (definitions, derivations, dry runs, complexity, edge cases) with practical coding/DSA reasoning questions.
- Every question must use an exact topicId from the list above.
- Provide exactly 4 distinct options and a 0-based correctIndex (0, 1, 2, or 3).
- Include codeSnippet only when helpful (short pseudocode/SQL/C++/JS, <= 10 lines, otherwise omit or empty string).
- Write a crisp 2-sentence explanation that teaches why the right option works and why the main trap fails.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are a strict computer science professor and technical interviewer designing accurate, unambiguous diagnostic questions locked to the given curriculum. Do not drift outside the listed topics.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  topicId: { type: 'string' },
                  difficulty: { type: 'string', enum: ['Foundation', 'Intermediate', 'Interview'] },
                  track: { type: 'string', enum: ['exam', 'dsa', 'both'] },
                  prompt: { type: 'string' },
                  codeSnippet: { type: 'string' },
                  options: {
                    type: 'array',
                    items: { type: 'string' },
                    minItems: 4,
                    maxItems: 4,
                  },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                },
                required: [
                  'topicId',
                  'difficulty',
                  'track',
                  'prompt',
                  'options',
                  'correctIndex',
                  'explanation',
                ],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) throw new Error('The AI did not return quiz questions.');
    const parsed = JSON.parse(jsonText) as {
      questions: Array<{
        topicId: string;
        difficulty: 'Foundation' | 'Intermediate' | 'Interview';
        track: PracticeTrack;
        prompt: string;
        codeSnippet?: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }>;
    };

    const topicMap = new Map(params.targetTopics.map((t) => [t.id, t]));
    const fallbackTopic = params.targetTopics[0];
    const results: QuizQuestionStored[] = (parsed.questions || [])
      .slice(0, params.questionCount)
      .map((q) => {
        const matchedTopic = topicMap.get(q.topicId) ?? fallbackTopic;
        const options = (q.options || []).slice(0, 4).map((o) => String(o).trim());
        while (options.length < 4) options.push('None of the above');
        const safeCorrect = Math.max(0, Math.min(3, Number(q.correctIndex) || 0));
        return {
          id: `q-${crypto.randomBytes(4).toString('hex')}`,
          topicId: matchedTopic.id,
          topicTitle: matchedTopic.title,
          difficulty:
            q.difficulty === 'Foundation' || q.difficulty === 'Interview'
              ? q.difficulty
              : 'Intermediate',
          track: q.track === 'exam' || q.track === 'dsa' ? q.track : matchedTopic.track,
          prompt: String(q.prompt).trim(),
          codeSnippet: q.codeSnippet?.trim() ? q.codeSnippet.trim() : undefined,
          options,
          correctIndex: safeCorrect,
          explanation: String(q.explanation || '').trim(),
        };
      });

    if (results.length === 0) {
      throw new Error('Could not generate diagnostic questions for this syllabus.');
    }
    return results;
  } catch (err) {
    throw new Error(normalizeJsonError(err));
  }
}

export async function generateMicroLessonWithAI(params: {
  userId: string;
  syllabus: Syllabus;
  topic: SyllabusTopic;
  currentStatus: string;
  currentScore: number;
}): Promise<MicroLesson> {
  const ai = getAiClient();
  const prompt = `Create a curriculum-locked micro-lesson and curated practice set for an engineering student.
University & Course: ${params.syllabus.university} · ${params.syllabus.code} — ${params.syllabus.title} (Sem ${params.syllabus.semester})
Unit ${params.topic.unitNumber} (${params.topic.unitTitle}): ${params.topic.title}
Topic Summary: ${params.topic.summary}
Key Concepts to Cover: ${params.topic.keyConcepts.join(', ')}
Student Current Level: ${params.currentStatus} (diagnostic score: ${params.currentScore}%).

Requirements:
- Keep it tightly anchored to this exact syllabus topic (no drifting into unrelated subjects).
- Tailor depth to the student's current level (${params.currentScore < 60 ? 'prioritize intuition, clear step-by-step foundations, and common exam mistakes' : 'move quickly to crisp edge cases, exam synthesis, and interview optimization'}).
- Provide 3 structured sections, each with a concise heading, clear 2-4 sentence body, and 1-sentence keyTakeaway.
- Provide 1 workedExample with 3-5 numbered walkthrough steps and final complexityOrResult.
- Provide 3 crisp examTips (tailored for semester university scoring) and 3 commonPitfalls.
- Provide 3 curated practiceProblems covering: (1) a "University Exam Question", (2) a "Coding / DSA Problem", and (3) a "Viva / Short Answer". Each needs a helpful hint and a concise solutionOutline.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are a clear, encouraging computer science mentor helping regional engineering students master both university semester exams and coding interviews without fluff.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            coreIdea: { type: 'string' },
            readMinutes: { type: 'integer' },
            sections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  heading: { type: 'string' },
                  body: { type: 'string' },
                  keyTakeaway: { type: 'string' },
                },
                required: ['heading', 'body', 'keyTakeaway'],
              },
            },
            workedExample: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                problem: { type: 'string' },
                walkthrough: { type: 'array', items: { type: 'string' } },
                complexityOrResult: { type: 'string' },
              },
              required: ['title', 'problem', 'walkthrough', 'complexityOrResult'],
            },
            examTips: { type: 'array', items: { type: 'string' } },
            commonPitfalls: { type: 'array', items: { type: 'string' } },
            practiceProblems: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  kind: {
                    type: 'string',
                    enum: ['University Exam Question', 'Coding / DSA Problem', 'Viva / Short Answer'],
                  },
                  difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
                  prompt: { type: 'string' },
                  hint: { type: 'string' },
                  solutionOutline: { type: 'string' },
                  timeComplexity: { type: 'string' },
                  spaceComplexity: { type: 'string' },
                },
                required: ['title', 'kind', 'difficulty', 'prompt', 'hint', 'solutionOutline'],
              },
            },
          },
          required: [
            'headline',
            'coreIdea',
            'readMinutes',
            'sections',
            'workedExample',
            'examTips',
            'commonPitfalls',
            'practiceProblems',
          ],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) throw new Error('The AI did not return lesson content.');
    const parsed = JSON.parse(jsonText) as Omit<
      MicroLesson,
      | 'id'
      | 'userId'
      | 'syllabusId'
      | 'topicId'
      | 'topicTitle'
      | 'unitLabel'
      | 'completedPracticeIds'
      | 'createdAt'
      | 'practiceProblems'
    > & {
      practiceProblems: Array<{
        title: string;
        kind: 'University Exam Question' | 'Coding / DSA Problem' | 'Viva / Short Answer';
        difficulty: 'Easy' | 'Medium' | 'Hard';
        prompt: string;
        hint: string;
        solutionOutline: string;
        timeComplexity?: string;
        spaceComplexity?: string;
      }>;
    };

    return {
      id: `lesson-${crypto.randomBytes(6).toString('hex')}`,
      userId: params.userId,
      syllabusId: params.syllabus.id,
      topicId: params.topic.id,
      topicTitle: params.topic.title,
      unitLabel: `Unit ${params.topic.unitNumber} · ${params.topic.unitTitle}`,
      headline: String(parsed.headline || params.topic.title),
      coreIdea: String(parsed.coreIdea || params.topic.summary),
      readMinutes: Math.max(4, Math.min(20, Number(parsed.readMinutes) || 8)),
      sections: (parsed.sections || []).slice(0, 4),
      workedExample: {
        title: String(parsed.workedExample?.title || 'Worked Example'),
        problem: String(parsed.workedExample?.problem || ''),
        walkthrough: (parsed.workedExample?.walkthrough || []).slice(0, 6),
        complexityOrResult: String(parsed.workedExample?.complexityOrResult || ''),
      },
      examTips: (parsed.examTips || []).slice(0, 4),
      commonPitfalls: (parsed.commonPitfalls || []).slice(0, 4),
      practiceProblems: (parsed.practiceProblems || []).slice(0, 4).map((p, idx) => ({
        id: `prac-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`,
        title: String(p.title),
        kind: p.kind,
        difficulty: p.difficulty === 'Easy' || p.difficulty === 'Hard' ? p.difficulty : 'Medium',
        prompt: String(p.prompt),
        hint: String(p.hint),
        solutionOutline: String(p.solutionOutline),
        timeComplexity: p.timeComplexity?.trim() || undefined,
        spaceComplexity: p.spaceComplexity?.trim() || undefined,
      })),
      completedPracticeIds: [],
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    throw new Error(normalizeJsonError(err));
  }
}
