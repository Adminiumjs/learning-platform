/** The e-mails' words by language. Each file is typed by the English one, so a language missing a word does not compile. */
import type { Tag } from "../labels.ts";
import { EN_US, type MailWords } from "./en-US.ts";

export const MAIL_WORDS: Partial<Record<Tag, MailWords>> = { "en-US": EN_US };
