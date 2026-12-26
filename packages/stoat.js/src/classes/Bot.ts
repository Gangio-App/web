import type {
  Bot as APIBot,
  DataEditBot,
  PublicBot as APIPublicBot,
} from "stoat-api";
import { decodeTime } from "ulid";

import type { BotCollection } from "../collections/BotCollection.js";
import type { BotFlags } from "../hydration/bot.js";
import { hydrate } from "../hydration/index.js";

import { PublicBot } from "./PublicBot.js";
import type { User } from "./User.js";

/**
 * Bot Class
 */
export class Bot {
  readonly #collection: BotCollection;
  readonly id: string;

  /**
   * Construct Bot
   * @param collection Collection
   * @param id Id
   */
  constructor(collection: BotCollection, id: string) {
    this.#collection = collection;
    this.id = id;
  }

  /**
   * Convert to string
   * @returns String
   */
  toString(): string {
    return `<@${this.id}>`;
  }

  /**
   * Whether this object exists
   */
  get $exists(): boolean {
    return !!this.#collection.getUnderlyingObject(this.id).id;
  }

  /**
   * Time when this user created their account
   */
  get createdAt(): Date {
    return new Date(decodeTime(this.id));
  }

  /**
   * Corresponding user
   */
  get user(): User | undefined {
    return this.#collection.client.users.get(this.id);
  }

  /**
   * Owner's Id
   */
  get ownerId(): string {
    return this.#collection.getUnderlyingObject(this.id).ownerId;
  }

  /**
   * Owner
   */
  get owner(): User | undefined {
    return this.#collection.client.users.get(this.ownerId);
  }

  /**
   * Bot Token
   */
  get token(): string {
    return this.#collection.getUnderlyingObject(this.id).token;
  }

  /**
   * Whether this bot can be invited by anyone
   */
  get public(): boolean {
    return this.#collection.getUnderlyingObject(this.id).public;
  }

  /**
   * Whether this bot has analytics enabled
   */
  get analytics(): boolean {
    return this.#collection.getUnderlyingObject(this.id).analytics;
  }

  /**
   * Whether this bot shows up on Discover
   */
  get discoverable(): boolean {
    return this.#collection.getUnderlyingObject(this.id).discoverable;
  }

  /**
   * Permissions this bot asks for when it is invited
   */
  get permissions(): string[] {
    return this.#collection.getUnderlyingObject(this.id).permissions ?? [];
  }

  /**
   * Data this bot asks to read when it is invited
   */
  get dataAccess(): string[] {
    return this.#collection.getUnderlyingObject(this.id).dataAccess ?? [];
  }

  /**
   * Interactions URL
   */
  get interactionsUrl(): string | undefined {
    return this.#collection.getUnderlyingObject(this.id).interactionsUrl;
  }

  /**
   * Link to terms of service
   */
  get termsOfServiceUrl(): string | undefined {
    return this.#collection.getUnderlyingObject(this.id).termsOfServiceUrl;
  }

  /**
   * Link to privacy policy
   */
  get privacyPolicyUrl(): string | undefined {
    return this.#collection.getUnderlyingObject(this.id).privacyPolicyUrl;
  }

  /**
   * Bot Flags
   */
  get flags(): BotFlags {
    return this.#collection.getUnderlyingObject(this.id).flags;
  }

  /**
   * Instantiate `PublicBot` class from this bot
   */
  get publicBot(): PublicBot {
    const bot = this.#collection.getUnderlyingObject(this.id);

    return new PublicBot(this.#collection.client, {
      _id: this.id,
      username: this.user?.username ?? "",
      avatar: this.user?.avatar?.id,
      description: this.user?.profile?.content,
      permissions: bot.permissions,
      data_access: bot.dataAccess,
      terms_of_service_url: bot.termsOfServiceUrl,
      privacy_policy_url: bot.privacyPolicyUrl,
    } as unknown as APIPublicBot);
  }

  /**
   * Edit a bot
   * @param data Changes
   */
  async edit(
    data: DataEditBot & {
      discoverable?: boolean;
      permissions?: string[];
      data_access?: string[];
      terms_of_service_url?: string;
      privacy_policy_url?: string;
    },
  ): Promise<void> {
    const bot = await this.#collection.client.api.patch(
      `/bots/${this.id as ""}`,
      data,
    );

    this.#collection.updateUnderlyingObject(
      this.id,
      hydrate("bot", bot as unknown as APIBot, this.#collection.client, false),
    );
  }

  /**
   * Delete a bot
   */
  async delete(): Promise<void> {
    await this.#collection.client.api.delete(`/bots/${this.id as ""}`);
    this.#collection.delete(this.id);
  }
}
