import type { File as APIFile, PublicBot as APIPublicBot } from "stoat-api";

import type { Client } from "../Client.js";

import { Channel } from "./Channel.js";
import { File } from "./File.js";
import { Server } from "./Server.js";

/**
 * Public Bot Class
 */
export class PublicBot {
  #client: Client;

  readonly id: string;
  readonly username: string;
  readonly avatar?: File;
  readonly description?: string;
  /** Permissions the bot asks for when it is invited */
  readonly permissions: string[];
  /** Data the bot asks to read when it is invited */
  readonly dataAccess: string[];
  /** Link to the bot's terms of service */
  readonly termsOfServiceUrl?: string;
  /** Link to the bot's privacy policy */
  readonly privacyPolicyUrl?: string;

  /**
   * Construct Public Bot
   * @param client Client
   * @param data Data
   */
  constructor(client: Client, data: APIPublicBot) {
    const bot = data as APIPublicBot & {
      permissions?: string[];
      data_access?: string[];
      terms_of_service_url?: string;
      privacy_policy_url?: string;
      description?: string;
    };

    this.#client = client;
    this.id = bot._id;
    this.username = bot.username;
    this.avatar = bot.avatar
      ? new File(client, {
          _id: bot.avatar,
          tag: "avatars",
        } as APIFile)
      : undefined;
    this.description = bot.description;
    this.permissions = bot.permissions ?? [];
    this.dataAccess = bot.data_access ?? [];
    this.termsOfServiceUrl = bot.terms_of_service_url;
    this.privacyPolicyUrl = bot.privacy_policy_url;
  }

  /**
   * Add the bot to a server
   * @param server Server
   */
  addToServer(server: Server | string): void {
    this.#client.api.post(`/bots/${this.id as ""}/invite`, {
      server: server instanceof Server ? server.id : server,
    });
  }

  /**
   * Add the bot to a group
   * @param group Group
   */
  addToGroup(group: Channel | string): void {
    // TODO: should use GroupChannel once that is added
    this.#client.api.post(`/bots/${this.id as ""}/invite`, {
      group: group instanceof Channel ? group.id : group,
    });
  }
}
