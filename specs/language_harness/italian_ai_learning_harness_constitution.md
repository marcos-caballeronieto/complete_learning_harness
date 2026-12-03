# Project Constitution: Italian AI Learning Harness

**Version:** 1.0  
**Target Domain:** Italian Language Acquisition (CEFR A1–B2)  
**Architecture:** Multi-device AI-orchestrated Knowledge Graph & Modern Spaced Repetition Harness  

---

## 1. Project Vision & Core Philosophy

This project builds an autonomous, highly structured language-learning platform designed for rapid iteration ("vibe coding"), lightweight maintenance, and cross-device persistence. 

### Core Principles
1. **Explicit Concept Topology over Unstructured RAG:** Italian grammar is structural and cumulative. Instead of relying on non-deterministic vector similarity searches, the system models the language as a **Directed Acyclic Graph (DAG)** of atomic concepts and prerequisite dependencies.
2. **Deterministic Schemas for AI:** The AI never emits unvalidated prose when creating learning assets. All flashcards, exercises, and error analyses are generated via OpenRouter through the **Vercel AI SDK** with strict **Zod schemas**.
3. **Scientific Memory Modeling (FSRS):** The memory model is powered by the **Free Spaced Repetition Scheduler (FSRS)** rather than legacy SM-2/Anki algorithms, modeling memory Stability, Retrievability, and Difficulty dynamically.
4. **Conversational Diagnostic Loop:** Passive review is augmented by active audio/text conversation. Systematic errors in conversation are diagnosed by an LLM agent, linked back to culprit concept nodes in the graph, and automatically converted into new SRS drill cards.

---

## 2. Technology Stack & Decision Matrix

| Layer | Technology | Selection Rationale |
| :--- | :--- | :--- |
| **Fullstack Framework** | **Next.js (App Router, TypeScript)** | Unified codebase for UI (React, Tailwind CSS, Shadcn UI), Edge/Node API route handlers, and server-side secret management. |
| **Database & Persistence** | **Supabase (PostgreSQL Free Tier)** | Enables seamless cross-device synchronization (desktop, tablet, mobile). Native support for relational integrity, JSONB data, and recursive graph traversal queries (`WITH RECURSIVE`). |
| **AI Model Gateway** | **OpenRouter API** | Provides model flexibility via a standard OpenAI-compatible API. Allows using fast, low-cost models (e.g., Claude 3.5 Haiku, Gemini 2.5 Flash, Llama 3.3 70B) for routine drills and frontier models (Claude 3.5 Sonnet, GPT-4o) for grammar diagnosis. |
| **AI Orchestration** | **Vercel AI SDK (`ai`)** | Standardized streaming primitives (`streamText`, `streamObject`) and native Zod schema enforcement (`generateObject`) for bulletproof JSON output generation. |
| **Spaced Repetition** | **`ts-fsrs`** | Zero-dependency TypeScript implementation of the DSR (Difficulty, Stability, Retrievability) spaced repetition algorithm, avoiding "Ease Hell" and supporting target-retention tuning. |
| **Speech-to-Text (STT)** | **Deepgram (`nova-2`, Italian)** | Sub-second latency audio transcription with high precision on Italian elisions, accents, and reflexive verb contractions (*l'amico*, *c'è*, *dimmelo*). |

---

## 3. System Architecture & Information Flow

```
                                 ┌────────────────────────────────────────────────────────┐
                                 │                   Client UI Layer                      │
                                 │     (Next.js App Router, Tailwind CSS, Shadcn UI)      │
                                 └───────────┬────────────────────────────────┬───────────┘
                                             │                                │
                       Speech Audio Streams  │                                │ Review Answers & Chat
                                             ▼                                ▼
                          ┌──────────────────────┐        ┌───────────────────────────────────┐
                          │     Deepgram API     │        │      Next.js Route Handlers       │
                          │ • Nova-2 Italian STT │        │  (Server Actions / Edge Runtimes) │
                          │ • Text-to-Speech     │        └───────┬───────────────────┬───────┘
                          └──────────────────────┘                │                   │
                                                                  ▼                   ▼
                                                ┌───────────────────────┐   ┌───────────────────┐
                                                │    OpenRouter API     │   │     Supabase      │
                                                │ (via Vercel AI SDK)   │   │   (PostgreSQL)    │
                                                │ • Card Generator      │   │ • Concept Graph   │
                                                │ • Conversational Bot  │   │ • FSRS Card State │
                                                │ • Error Diagnostic    │   │ • Error Ledger    │
                                                └───────────────────────┘   └───────────────────┘
```

---

## 4. Database Schema (Supabase DDL)

Execute this schema in the Supabase SQL Editor to initialize all tables, foreign keys, and indexes.

```sql
-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Concept Nodes (Atomic Language Units)
CREATE TABLE concept_nodes (
    id TEXT PRIMARY KEY,                       -- e.g., 'gram_are_verbs'
    title TEXT NOT NULL,                      -- '§1 Present Tense: -ARE Verbs'
    category TEXT NOT NULL CHECK (category IN ('grammar', 'vocabulary')),
    cefr_level TEXT DEFAULT 'A1',
    description TEXT NOT NULL,                -- Core grammatical rules/summary
    mastery_score REAL DEFAULT 0.0,           -- Aggregated rolling score [0.0 - 1.0]
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Concept Dependencies (Directed Graph Edges)
CREATE TABLE concept_dependencies (
    prerequisite_id TEXT REFERENCES concept_nodes(id) ON DELETE CASCADE,
    dependent_id TEXT REFERENCES concept_nodes(id) ON DELETE CASCADE,
    PRIMARY KEY (prerequisite_id, dependent_id)
);

-- 3. Spaced Repetition Cards (FSRS State)
CREATE TABLE cards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    node_id TEXT NOT NULL REFERENCES concept_nodes(id) ON DELETE CASCADE,
    card_type TEXT NOT NULL CHECK (card_type IN ('cloze', 'translation', 'audio', 'conjugation')),
    content JSONB NOT NULL,                   -- { prompt, solution, context, hints, audio_text }
    
    -- FSRS Parameters
    state INT DEFAULT 0 NOT NULL,             -- 0=New, 1=Learning, 2=Review, 3=Relearning
    due TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    stability REAL DEFAULT 0.0 NOT NULL,
    difficulty REAL DEFAULT 0.0 NOT NULL,
    elapsed_days INT DEFAULT 0 NOT NULL,
    scheduled_days INT DEFAULT 0 NOT NULL,
    reps INT DEFAULT 0 NOT NULL,
    lapses INT DEFAULT 0 NOT NULL,
    last_review TIMESTAMPTZ,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Review Logs (FSRS Learning History)
CREATE TABLE review_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    card_id UUID NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 4), -- 1=Again, 2=Hard, 3=Good, 4=Easy
    state INT NOT NULL,
    due TIMESTAMPTZ NOT NULL,
    stability REAL NOT NULL,
    difficulty REAL NOT NULL,
    elapsed_days INT NOT NULL,
    last_elapsed_days INT NOT NULL,
    scheduled_days INT NOT NULL,
    review_time TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 5. Conversational Error Ledger
CREATE TABLE conversation_errors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    node_id TEXT NOT NULL REFERENCES concept_nodes(id) ON DELETE CASCADE,
    user_utterance TEXT NOT NULL,
    corrected_utterance TEXT NOT NULL,
    rule_broken TEXT NOT NULL,
    remedial_card_id UUID REFERENCES cards(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_cards_due ON cards(due);
CREATE INDEX idx_cards_node_id ON cards(node_id);
CREATE INDEX idx_deps_prereq ON concept_dependencies(prerequisite_id);
CREATE INDEX idx_deps_dep ON concept_dependencies(dependent_id);
```

---

## 5. Curriculum Graph Topology: Initial Seed Data

Based on the foundational curriculum, the initial 18 nodes (9 Grammar, 9 Vocabulary) are arranged into a dependency hierarchy.

### Dependency Flow Diagram

```
[§5 Articles: Def & Indef] ───────────────┬────────────────────────► [§7 Possessives]
              │                            │                               │
              ▼                            ▼                               ▼
     [Vocab: Food & Drinks]      [§8 Prepositions + Arts]           [Vocab: Family]
     [Vocab: Places in City]               │
     [Vocab: Colors]                       ▼
     [Vocab: Common Adjectives]  [Vocab: Places in City (Advanced)]

[§1 -ARE Verbs] ───► [§2 -ERE & -IRE Verbs] ───► [§4 Irregular: Essential Four]
         │                                               │
         ▼                                               ▼
[Vocab: Common Verbs]                           [§3 Likes: PIACERE]
[§9 Negation]                                   [Vocab: Time & Weather]

Standalone / Functional:
[§6 Question Words]
[Vocab: Numbers & Money]
[Vocab: Useful Expressions]
```

### Module Node Manifest & Prerequisites

```sql
INSERT INTO concept_nodes (id, title, category, cefr_level, description) VALUES
-- Grammar Track
('gram_are_verbs', '§1 Present Tense: -ARE Verbs', 'grammar', 'A1', 'Regular present indicative conjugation for -are verbs (parlare, cantare, mangiare). Drop -are and add: -o, -i, -a, -iamo, -ate, -ano.'),
('gram_ere_ire_verbs', '§2 Present Tense: -ERE and -IRE Verbs', 'grammar', 'A1', 'Conjugation rules for -ere and regular/isc -ire verbs (vedere, dormire, capire).'),
('gram_piacere', '§3 Expressing Likes: PIACERE', 'grammar', 'A1', 'Indirect construction of piacere (mi piace + singular/verb, mi piacciono + plural). Grammatical subject follows the verb.'),
('gram_irregular_essential', '§4 Irregular Verbs: The Essential Four', 'grammar', 'A1', 'Present indicative of essere (to be), avere (to have), fare (to make/do), and andare (to go).'),
('gram_articles', '§5 Articles: Definite and Indefinite', 'grammar', 'A1', 'Gender and phonology rules for definite (il, lo, la, l'', i, gli, le) and indefinite (un, uno, una, un'') articles.'),
('gram_question_words', '§6 Question Words', 'grammar', 'A1', 'Interrogatives: chi, che cosa/cosa, dove, quando, come, perché, quanto/a/i/e, quale/i.'),
('gram_possessives', '§7 Possessives', 'grammar', 'A1', 'Possessive adjectives with definite articles (il mio, la tua). Omission rule with singular family members (mio padre vs. il mio cane).'),
('gram_prepositions_articles', '§8 Prepositions + Articles', 'grammar', 'A1', 'Preposizioni articolate (di, a, da, in, su combined with definite articles: del, alla, dal, nello, sui, etc.).'),
('gram_negation', '§9 Negation', 'grammar', 'A1', 'Constructing negative sentences using non before the verb, and double negatives (non... mai, non... niente, non... nessuno).'),

-- Vocabulary Track
('vocab_numbers_money', 'Numbers & Money', 'vocabulary', 'A1', 'Cardinal numbers 1-1000+, euros, asking prices, payment expressions.'),
('vocab_food_drinks', 'Food & Drinks', 'vocabulary', 'A1', 'Common meals, ordering at a bar/restaurant, food groups, and beverage vocabulary.'),
('vocab_family', 'Family', 'vocabulary', 'A1', 'Nuclear and extended family terminology, kinship relations, age statements.'),
('vocab_time_weather', 'Time & Weather', 'vocabulary', 'A1', 'Telling time (che ore sono / è l''una), days of the week, months, weather idioms with fare (fa caldo, fa freddo).'),
('vocab_places_city', 'Places in the City', 'vocabulary', 'A1', 'Urban locations (stazione, farmacia, piazza, duomo), directions, spatial prepositions.'),
('vocab_colors', 'Colors', 'vocabulary', 'A1', 'Basic color adjectives, gender and plural agreements, irregular color plurals (blu, rosa).'),
('vocab_common_adj', 'Common Adjectives', 'vocabulary', 'A1', 'High-frequency descriptive adjectives, four-ending (-o/-a/-i/-e) and two-ending (-e/-i) patterns.'),
('vocab_common_verbs', 'Common Verbs', 'vocabulary', 'A1', 'High-frequency verbs for daily routines and interactions.'),
('vocab_useful_expr', 'Useful Expressions', 'vocabulary', 'A1', 'Survival phrases, politeness strategies (per favore, grazie, prego, mi scusi), greetings, and conversational fillers.');

-- Dependencies
INSERT INTO concept_dependencies (prerequisite_id, dependent_id) VALUES
('gram_are_verbs', 'gram_ere_ire_verbs'),
('gram_are_verbs', 'vocab_common_verbs'),
('gram_are_verbs', 'gram_negation'),
('gram_ere_ire_verbs', 'gram_irregular_essential'),
('gram_irregular_essential', 'gram_piacere'),
('gram_irregular_essential', 'vocab_time_weather'),
('gram_articles', 'gram_possessives'),
('gram_articles', 'gram_prepositions_articles'),
('gram_articles', 'vocab_food_drinks'),
('gram_articles', 'vocab_colors'),
('gram_articles', 'vocab_common_adj'),
('gram_possessives', 'vocab_family'),
('gram_prepositions_articles', 'vocab_places_city');
```

---

## 6. Spaced Repetition Engine: FSRS Mechanics

The engine uses `ts-fsrs` to model memory retrievability dynamically.

### Mathematical Foundations
Memory state is represented by a 3-tuple $(D, S, R)$:
* **Difficulty ($D \in [1, 10]$):** Inherent complexity of the card.
* **Stability ($S \ge 0.1$):** Number of days required for recall probability to drop to the target retention rate.
* **Retrievability ($R \in [0, 1]$):** Current recall probability at time $t$ (days since last review):
  $$R(t) = \left(1 + \text{factor} \cdot \frac{t}{S}\right)^{-1}$$

```
Retrievability (R)
 1.0 ┬────────────
     │\
     │ \  Interval 1 (S1)
     │  \
 0.9 ┼───\─────────────┐ (Target Retention Threshold = 0.90)
     │    \            │
     │     \           ▼ Review (Rating: Good) -> Stability Increases
     │      \      ┌───────
     │       \     │\
     │        \    │ \     Interval 2 (S2 > S1)
     │         \   │  \
 0.0 ┴──────────┴──┴───\────────► Time (Days)
```

### Review State Transitions in TypeScript
```typescript
import { fsrs, Rating, RecordLogItem, Card as FSRSCard } from 'ts-fsrs';

// Initialize FSRS with a target retention rate of 90%
const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: 365,
  w: [
    0.40255, 1.18385, 3.173, 15.69105,
    7.1949, 0.5345, 1.4604, 0.0046,
    1.54575, 0.1192, 1.01925, 1.9395,
    0.11, 0.29605, 0.22695, 0.5698,
    2.85535
  ]
});

export function handleCardReview(
  card: FSRSCard, 
  rating: Rating // 1: Again, 2: Hard, 3: Good, 4: Easy
): RecordLogItem {
  const now = new Date();
  const schedulingRecords = scheduler.repeat(card, now);
  return schedulingRecords[rating];
}
```

---

## 7. AI Orchestration, Schemas & Prompts

### A. Flashcard Generation Schema (Zod)
Ensures generated drill cards adhere strictly to database column requirements.

```typescript
import { z } from 'zod';

export const GeneratedCardSetSchema = z.object({
  cards: z.array(z.object({
    card_type: z.enum(['cloze', 'translation', 'conjugation']),
    prompt: z.string().describe('The question or cloze sentence. Use brackets for blanks: e.g. "Ieri io [ho parlato] con Marco."'),
    solution: z.string().describe('The exact answer or filling term.'),
    context: z.string().describe('English translation or context explanation.'),
    hints: z.array(z.string()).describe('Clues to assist without revealing the answer.'),
    audio_text: z.string().describe('Full Italian sentence for text-to-speech rendering.')
  }))
});
```

### B. Conversational Error Diagnosis Schema
Run post-conversation to extract mistakes, correlate them to the concept graph, and formulate remedial cards.

```typescript
import { z } from 'zod';

export const ConversationDiagnosisSchema = z.object({
  overall_feedback: z.string().describe('Encouraging summary in Italian of conversational strengths.'),
  detected_errors: z.array(z.object({
    user_utterance: z.string().describe('Exact erroneous phrase produced by the user.'),
    corrected_utterance: z.string().describe('Native correction of the sentence.'),
    target_node_id: z.string().describe('The matching ID from concept_nodes table.'),
    rule_broken: z.string().describe('Explanation of why this violates Italian grammar.'),
    remedial_card: z.object({
      prompt: z.string(),
      solution: z.string(),
      context: z.string(),
      audio_text: z.string()
    })
  }))
});
```

### C. OpenRouter Client Configuration
```typescript
import { createOpenAI } from '@ai-sdk/openai';

export const openrouter = createOpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY!,
  headers: {
    'HTTP-Referer': 'https://italian-ai-harness.local',
    'X-Title': 'Italian AI Learning Harness'
  }
});

// Standard model configurations
export const MODELS = {
  FAST_EXEC: 'google/gemini-2.5-flash',       // For interactive roleplay & card generation
  DEEP_DIAGNOSTIC: 'anthropic/claude-3.5-sonnet' // For structural grammar extraction
};
```

---

## 8. Speech Processing Pipeline (Deepgram)

### Speech-to-Text (STT) Client Integration
```typescript
import { createClient } from '@deepgram/sdk';

const deepgram = createClient(process.env.DEEPGRAM_API_KEY!);

export async function transcribeAudio(audioBlob: Buffer): Promise<string> {
  const { result, error } = await deepgram.listen.prerecorded.transcribeFile(
    audioBlob,
    {
      model: 'nova-2',
      language: 'it',
      smart_format: true,
      punctuate: true
    }
  );

  if (error || !result) {
    throw new Error(`Deepgram transcription failed: ${error?.message}`);
  }

  return result.results.channels[0].alternatives[0].transcript;
}
```

---

## 9. Recursive Graph Queries (Supabase SQL)

### Finding Unlocked Learning Frontiers
A node is considered ready to learn when all its prerequisites have a `mastery_score >= 0.8` (or it has no prerequisites) and the node itself has a `mastery_score < 0.8`.

```sql
CREATE OR REPLACE FUNCTION get_unlocked_frontier()
RETURNS SETOF concept_nodes AS $$
BEGIN
    RETURN QUERY
    SELECT cn.*
    FROM concept_nodes cn
    WHERE cn.mastery_score < 0.8
      AND NOT EXISTS (
          -- Find any prerequisite that is NOT yet mastered
          SELECT 1
          FROM concept_dependencies cd
          JOIN concept_nodes prereq ON cd.prerequisite_id = prereq.id
          WHERE cd.dependent_id = cn.id
            AND prereq.mastery_score < 0.8
      );
END;
$$ LANGUAGE plpgsql;
```

### Backtracking Root Causes on Repetitive Card Failures
When a card has $\ge 3$ lapses, traverse up the prerequisite tree to inspect upstream foundational concepts:

```sql
CREATE OR REPLACE FUNCTION trace_upstream_prerequisites(start_node_id TEXT)
RETURNS TABLE (
    ancestor_id TEXT,
    title TEXT,
    mastery_score REAL,
    depth INT
) AS $$
BEGIN
    RETURN QUERY
    WITH RECURSIVE ancestor_tree AS (
        -- Anchor member: direct prerequisites
        SELECT 
            cd.prerequisite_id AS node_id,
            1 AS depth
        FROM concept_dependencies cd
        WHERE cd.dependent_id = start_node_id
        
        UNION ALL
        
        -- Recursive member: parents of parents
        SELECT 
            cd.prerequisite_id AS node_id,
            at.depth + 1 AS depth
        FROM concept_dependencies cd
        JOIN ancestor_tree at ON cd.dependent_id = at.node_id
    )
    SELECT 
        cn.id AS ancestor_id,
        cn.title,
        cn.mastery_score,
        at.depth
    FROM ancestor_tree at
    JOIN concept_nodes cn ON at.node_id = cn.id
    ORDER BY at.depth ASC;
END;
$$ LANGUAGE plpgsql;
```

---

## 10. Development Roadmap & Implementation Steps

```
┌────────────────────────────────────────────────────────┐
│ Phase 1: Database Setup & Seed Execution              │
│ • Apply Supabase DDL schema                            │
│ • Seed initial 18 concept nodes and dependencies       │
│ • Verify recursive SQL queries in Supabase Studio      │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 2: Core SRS Review Engine                        │
│ • Install and configure `ts-fsrs`                       │
│ • Build flashcard review page (Flip card, 1-4 buttons) │
│ • Implement Next.js Server Action to update cards      │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 3: AI Flashcard Generator                       │
│ • Connect Vercel AI SDK to OpenRouter API              │
│ • Create node expansion view with "Generate 5 Cards"   │
│ • Validate and persist cards into Supabase             │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 4: Conversational Audio Drills & Error Ledger    │
│ • Connect browser MediaRecorder to Deepgram STT        │
│ • Build text/voice roleplay chat interface             │
│ • Implement post-session diagnostic analysis pass      │
│ • Auto-generate remedial cards from extracted errors   │
└────────────────────────────────────────────────────────┘
```