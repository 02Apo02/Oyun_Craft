import { prisma } from './database';
import { redis, cacheBannedWords } from './redis';

// Turkish + English profanity list
const DEFAULT_BANNED_WORDS = [
  // Turkish
  'amk', 'aq', 'oç', 'sik', 'siktir', 'orospu', 'piç', 'yarrak', 'pezevenk',
  'kahpe', 'dalyarak', 'göt', 'yavşak', 'şerefsiz', 'ibne', 'kevaşe', 'orosbu',
  'sikerim', 'sikik', 'gavat', 'dönek', 'şerefsiz', 'it', 'köpek', 'pezevenk',
  // English
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'damn', 'cunt', 'dick',
  'pussy', 'whore', 'slut', 'retard', 'nigger', 'fag', 'faggot', 'cock',
  'bullshit', 'motherfucker', 'crap', 'piss', 'wanker', 'twat', 'bollocks',
];

export class ChatModeration {
  constructor() {
    this.bannedWords = [];
    this.loadBannedWords();
  }

  async loadBannedWords() {
    // Try cache first
    const cached = await redis.get('banned_words');
    if (cached) {
      this.bannedWords = JSON.parse(cached);
      return;
    }

    // Load from database
    const words = await prisma.bannedWord.findMany();
    if (words.length === 0) {
      // Initialize with defaults
      await this.initializeDefaultWords();
    } else {
      this.bannedWords = words.map(w => ({ word: w.word, level: w.level }));
    }

    await cacheBannedWords(this.bannedWords);
  }

  async initializeDefaultWords() {
    const data = DEFAULT_BANNED_WORDS.map(word => ({
      word: word.toLowerCase(),
      level: 2, // Block message
    }));

    await prisma.bannedWord.createMany({
      data,
      skipDuplicates: true,
    });

    this.bannedWords = data;
  }

  async checkMessage(message, userId) {
    const lowerMessage = message.toLowerCase();
    const violations = [];

    for (const { word, level } of this.bannedWords) {
      // Exact match or word boundary match
      const regex = new RegExp(`\\b${word}\\b|${word}`, 'gi');
      if (regex.test(lowerMessage)) {
        violations.push({ word, level });
      }
    }

    if (violations.length === 0) {
      return { allowed: true, filtered: message };
    }

    // Check max violation level
    const maxLevel = Math.max(...violations.map(v => v.level));

    // Level 3: Instant ban
    if (maxLevel >= 3) {
      await this.banUser(userId, 'Severe profanity violation', 24 * 60); // 24 hours
      return { allowed: false, reason: 'banned', violations };
    }

    // Level 2: Block message
    if (maxLevel >= 2) {
      await this.logViolation(userId, message, violations);
      return { allowed: false, reason: 'profanity', violations };
    }

    // Level 1: Filter words
    let filtered = message;
    for (const { word } of violations) {
      const regex = new RegExp(`\\b${word}\\b|${word}`, 'gi');
      filtered = filtered.replace(regex, '*'.repeat(word.length));
    }

    return { allowed: true, filtered, violations };
  }

  async banUser(userId, reason, minutes) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        isBanned: true,
        banReason: reason,
        banUntil: new Date(Date.now() + minutes * 60000),
      },
    });

    // Log admin action
    await prisma.adminAction.create({
      data: {
        adminId: 'system',
        action: 'AUTO_BAN',
        targetUserId: userId,
        details: reason,
      },
    });
  }

  async logViolation(userId, message, violations) {
    // Store for admin review
    await redis.lpush('chat_violations', JSON.stringify({
      userId,
      message,
      violations,
      timestamp: Date.now(),
    }));

    // Keep only last 1000
    await redis.ltrim('chat_violations', 0, 999);
  }

  // Admin: Add banned word
  async addBannedWord(word, level = 2) {
    const added = await prisma.bannedWord.create({
      data: { word: word.toLowerCase(), level },
    });

    await this.loadBannedWords(); // Refresh cache
    return added;
  }

  // Admin: Remove banned word
  async removeBannedWord(word) {
    await prisma.bannedWord.deleteMany({
      where: { word: word.toLowerCase() },
    });

    await this.loadBannedWords();
  }
}

export const chatModeration = new ChatModeration();
