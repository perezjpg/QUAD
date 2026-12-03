'use strict';

const { ApplicationCommandOptionType, MessageFlags } = require('discord.js');
const { UserError } = require('./errors');
const { t, localeFor } = require('./i18n');

const OptionType = ApplicationCommandOptionType;

/** Turn a string/object payload into something both APIs accept. */
function normalize(payload, { isInteraction }) {
  const data = typeof payload === 'string' ? { content: payload } : { ...payload };

  if (data.embed) {
    data.embeds = [...(data.embeds || []), data.embed];
    delete data.embed;
  }

  const wantsEphemeral = data.ephemeral === true;
  delete data.ephemeral;

  if (isInteraction && wantsEphemeral) {
    data.flags = (data.flags || 0) | MessageFlags.Ephemeral;
  }
  if (!isInteraction) {
    // Message sends reject interaction-only fields.
    delete data.flags;
    data.allowedMentions ??= { repliedUser: false };
  }
  return data;
}

/**
 * One object that behaves the same whether the command came in as a slash
 * command or as a prefixed message. Commands only ever talk to this.
 */
class Context {
  constructor({
    client,
    command,
    interaction = null,
    message = null,
    tokens = [],
    prefix = '',
    invokedAs = null,
  }) {
    this.client = client;
    this.command = command;
    this.interaction = interaction;
    this.message = message;
    this.tokens = tokens;
    this.prefix = prefix;
    /** The name or alias actually typed, so aliases can change behaviour. */
    this.invokedAs = (invokedAs ?? command.name).toLowerCase();

    this.isSlash = Boolean(interaction);
    const source = interaction || message;

    this.guild = source.guild;
    this.channel = source.channel;
    this.user = interaction ? interaction.user : message.author;
    this.member = source.member;

    /** @type {Map<string, any>} resolved option values (prefix mode only) */
    this.options = new Map();
    this.subcommand = null;
    this.subcommandGroup = null;

    this.deferred = false;
    this.responded = false;
    /** The message we sent, so editReply() can update it in prefix mode. */
    this.responseMessage = null;
  }

  /** The language this guild speaks; English outside a guild. */
  get locale() {
    return localeFor(this.guild?.id);
  }

  /** Translate a dotted key in this guild's language. */
  t(key, vars) {
    return t(this.locale, key, vars);
  }

  // ─── Replying ──────────────────────────────────────────────────────────────

  async deferReply({ ephemeral = false } = {}) {
    if (this.deferred || this.responded) return;
    this.deferred = true;
    if (this.isSlash) {
      await this.interaction.deferReply(
        ephemeral ? { flags: MessageFlags.Ephemeral } : {},
      );
    } else {
      await this.channel.sendTyping().catch(() => {});
    }
  }

  async reply(payload) {
    const data = normalize(payload, { isInteraction: this.isSlash });

    if (this.isSlash) {
      if (this.deferred && !this.responded) {
        this.responded = true;
        return this.interaction.editReply(data);
      }
      if (this.responded) return this.interaction.followUp(data);
      this.responded = true;
      return this.interaction.reply(data);
    }

    this.responded = true;
    const sent = await this.message.reply(data).catch(() => this.channel.send(data));
    this.responseMessage ??= sent;
    return sent;
  }

  async editReply(payload) {
    const data = normalize(payload, { isInteraction: this.isSlash });
    if (this.isSlash) {
      // Ephemerality is fixed when the reply is first created; the edit endpoint
      // rejects the flag, so drop it rather than making every caller remember.
      if (data.flags) data.flags &= ~MessageFlags.Ephemeral;
      this.responded = true;
      return this.interaction.editReply(data);
    }
    if (this.responseMessage) return this.responseMessage.edit(data);
    return this.reply(payload);
  }

  async followUp(payload) {
    const data = normalize(payload, { isInteraction: this.isSlash });
    if (this.isSlash) return this.interaction.followUp(data);
    return this.channel.send(data);
  }

  /** Fire-and-forget send to the channel, never a reply thread. */
  async send(payload) {
    return this.channel.send(normalize(payload, { isInteraction: false }));
  }

  /**
   * Like reply(), but always resolves to a real Message.
   * A slash reply hands back an InteractionResponse, which supports collectors
   * but not message methods like .react() — this normalises that away.
   */
  async replyMessage(payload) {
    const result = await this.reply(payload);
    return typeof result?.fetch === 'function' && typeof result.react !== 'function'
      ? result.fetch()
      : result;
  }

  // ─── Option access ─────────────────────────────────────────────────────────

  getSubcommand(required = true) {
    if (this.isSlash) return this.interaction.options.getSubcommand(required);
    if (required && !this.subcommand) {
      throw new UserError(`Missing subcommand. Usage: \`${this.usage()}\``);
    }
    return this.subcommand;
  }

  getSubcommandGroup(required = false) {
    if (this.isSlash) return this.interaction.options.getSubcommandGroup(required);
    return this.subcommandGroup;
  }

  getString(name, required = false) {
    return this.#get(name, required, (o) => o.getString(name, required));
  }

  getInteger(name, required = false) {
    return this.#get(name, required, (o) => o.getInteger(name, required));
  }

  getNumber(name, required = false) {
    return this.#get(name, required, (o) => o.getNumber(name, required));
  }

  getBoolean(name, required = false) {
    return this.#get(name, required, (o) => o.getBoolean(name, required));
  }

  getUser(name, required = false) {
    return this.#get(name, required, (o) => o.getUser(name, required));
  }

  getMember(name) {
    if (this.isSlash) return this.interaction.options.getMember(name);
    const value = this.options.get(name);
    return value?.member ?? null;
  }

  getChannel(name, required = false) {
    return this.#get(name, required, (o) => o.getChannel(name, required));
  }

  getRole(name, required = false) {
    return this.#get(name, required, (o) => o.getRole(name, required));
  }

  getAttachment(name, required = false) {
    return this.#get(name, required, (o) => o.getAttachment(name, required));
  }

  #get(name, required, slashGetter) {
    if (this.isSlash) return slashGetter(this.interaction.options);
    const value = this.options.get(name);
    if ((value === undefined || value === null) && required) {
      throw new UserError(`Missing \`${name}\`. Usage: \`${this.usage()}\``);
    }
    // User options resolve to { user, member }; unwrap for getUser().
    if (value && typeof value === 'object' && 'user' in value && 'member' in value) {
      return value.user ?? null;
    }
    return value ?? null;
  }

  /** Human-readable usage line for this command (and subcommand, if any). */
  usage() {
    const prefix = this.prefix || '/';
    return buildUsage(this.command, prefix, this.subcommand, this.subcommandGroup);
  }

  // ─── Prefix argument parsing ───────────────────────────────────────────────

  /**
   * Map raw tokens onto the command's declared slash options so prefix commands
   * get the same names, types and validation the slash version gets.
   */
  async resolveArgs() {
    if (this.isSlash) return;

    const json = this.command.json;
    let optionDefs = json.options || [];
    let tokens = [...this.tokens];

    // Descend into subcommand groups / subcommands.
    if (optionDefs.some((o) => o.type === OptionType.SubcommandGroup)) {
      const name = (tokens[0] || '').toLowerCase();
      const group = optionDefs.find(
        (o) => o.type === OptionType.SubcommandGroup && o.name === name,
      );
      if (!group) {
        const names = optionDefs.map((o) => o.name).join(', ');
        throw new UserError(`Unknown subcommand. Available: ${names}`);
      }
      tokens.shift();
      this.subcommandGroup = group.name;
      optionDefs = group.options || [];
    }

    if (optionDefs.some((o) => o.type === OptionType.Subcommand)) {
      const name = (tokens[0] || '').toLowerCase();
      const sub = optionDefs.find((o) => o.type === OptionType.Subcommand && o.name === name);
      if (!sub) {
        const names = optionDefs
          .filter((o) => o.type === OptionType.Subcommand)
          .map((o) => o.name)
          .join(', ');
        throw new UserError(`Unknown subcommand \`${name || '(none)'}\`. Available: ${names}`);
      }
      tokens.shift();
      this.subcommand = sub.name;
      optionDefs = sub.options || [];
    }

    const greedyName = this.#greedyOption(optionDefs);

    for (const def of optionDefs) {
      let raw;
      if (def.name === greedyName && tokens.length) {
        // The greedy option swallows everything left, so
        // `!play never gonna give you up` works without quoting.
        raw = tokens.join(' ');
        tokens = [];
      } else {
        raw = tokens.shift();
      }

      if (raw === undefined || raw === '') {
        if (def.required) {
          throw new UserError(
            `Missing required argument \`${def.name}\`.\nUsage: \`${this.usage()}\``,
          );
        }
        continue;
      }

      // An optional choice that does not match leaves the word for the next
      // option, so `!purge 20 bots` and `!purge 20 @user` both work.
      if (!def.required && def.choices?.length && def.name !== greedyName && !this.#matchesChoice(def, raw)) {
        tokens.unshift(raw);
        continue;
      }

      this.options.set(def.name, await this.#coerce(def, raw));
    }
  }

  /**
   * Which option consumes all remaining words in prefix mode.
   *
   * A command sets `greedy` to name one explicitly (a plain string, or a map of
   * subcommand → option name). Otherwise the trailing string option wins, which
   * is the right guess for `!say <message>` and friends. Options declared after
   * the greedy one are unreachable from prefix commands — use the slash form.
   */
  #greedyOption(optionDefs) {
    const declared = this.command.greedy;
    if (typeof declared === 'string') return declared;
    if (declared && typeof declared === 'object') {
      const key = this.subcommand ?? '*';
      if (declared[key]) return declared[key];
    }
    const last = optionDefs.at(-1);
    return last?.type === OptionType.String ? last.name : null;
  }

  #matchesChoice(def, raw) {
    const word = raw.toLowerCase();
    return def.choices.some((c) => String(c.value).toLowerCase() === word || c.name.toLowerCase() === word);
  }

  async #coerce(def, raw) {
    switch (def.type) {
      case OptionType.String: {
        if (def.choices?.length) {
          const match = def.choices.find(
            (c) =>
              String(c.value).toLowerCase() === raw.toLowerCase() ||
              c.name.toLowerCase() === raw.toLowerCase(),
          );
          if (!match) {
            const names = def.choices.map((c) => `\`${c.value}\``).join(', ');
            throw new UserError(`\`${def.name}\` must be one of: ${names}`);
          }
          return match.value;
        }
        if (def.min_length && raw.length < def.min_length) {
          throw new UserError(`\`${def.name}\` must be at least ${def.min_length} characters.`);
        }
        if (def.max_length && raw.length > def.max_length) {
          throw new UserError(`\`${def.name}\` must be at most ${def.max_length} characters.`);
        }
        return raw;
      }

      case OptionType.Integer:
      case OptionType.Number: {
        const value =
          def.type === OptionType.Integer ? Number.parseInt(raw, 10) : Number.parseFloat(raw);
        if (!Number.isFinite(value)) {
          throw new UserError(`\`${def.name}\` must be a number, got \`${raw}\`.`);
        }
        if (def.min_value !== undefined && value < def.min_value) {
          throw new UserError(`\`${def.name}\` must be at least ${def.min_value}.`);
        }
        if (def.max_value !== undefined && value > def.max_value) {
          throw new UserError(`\`${def.name}\` must be at most ${def.max_value}.`);
        }
        if (def.choices?.length && !def.choices.some((c) => c.value === value)) {
          const names = def.choices.map((c) => `\`${c.value}\``).join(', ');
          throw new UserError(`\`${def.name}\` must be one of: ${names}`);
        }
        return value;
      }

      case OptionType.Boolean: {
        const truthy = ['true', 'yes', 'y', 'on', '1', 'enable', 'enabled'];
        const falsy = ['false', 'no', 'n', 'off', '0', 'disable', 'disabled'];
        const lowered = raw.toLowerCase();
        if (truthy.includes(lowered)) return true;
        if (falsy.includes(lowered)) return false;
        throw new UserError(`\`${def.name}\` must be true or false, got \`${raw}\`.`);
      }

      case OptionType.User:
      case OptionType.Mentionable: {
        const resolved = await this.#resolveUser(raw);
        if (!resolved) throw new UserError(`Could not find a user matching \`${raw}\`.`);
        return resolved;
      }

      case OptionType.Channel: {
        const channel = this.#resolveChannel(raw, def.channel_types);
        if (!channel) throw new UserError(`Could not find a channel matching \`${raw}\`.`);
        return channel;
      }

      case OptionType.Role: {
        const role = this.#resolveRole(raw);
        if (!role) throw new UserError(`Could not find a role matching \`${raw}\`.`);
        return role;
      }

      case OptionType.Attachment: {
        const attachment = this.message.attachments.first();
        if (!attachment) throw new UserError('Attach a file to use this command.');
        return attachment;
      }

      default:
        return raw;
    }
  }

  async #resolveUser(raw) {
    const id = raw.match(/^<@!?(\d{15,25})>$/)?.[1] ?? (/^\d{15,25}$/.test(raw) ? raw : null);

    if (id) {
      const member = await this.guild?.members.fetch(id).catch(() => null);
      if (member) return { user: member.user, member };
      const user = await this.client.users.fetch(id).catch(() => null);
      return user ? { user, member: null } : null;
    }

    if (!this.guild) return null;
    const query = raw.toLowerCase().replace(/^@/, '');
    const found =
      this.guild.members.cache.find(
        (m) =>
          m.user.username.toLowerCase() === query ||
          m.displayName.toLowerCase() === query ||
          m.user.tag.toLowerCase() === query,
      ) ??
      (await this.guild.members
        .fetch({ query, limit: 1 })
        .then((c) => c.first())
        .catch(() => null));

    return found ? { user: found.user, member: found } : null;
  }

  #resolveChannel(raw, allowedTypes) {
    const id = raw.match(/^<#(\d{15,25})>$/)?.[1] ?? (/^\d{15,25}$/.test(raw) ? raw : null);
    const query = raw.toLowerCase().replace(/^#/, '');

    const channel =
      (id && this.guild?.channels.cache.get(id)) ||
      this.guild?.channels.cache.find((c) => c.name.toLowerCase() === query);

    if (!channel) return null;
    if (allowedTypes?.length && !allowedTypes.includes(channel.type)) return null;
    return channel;
  }

  #resolveRole(raw) {
    const id = raw.match(/^<@&(\d{15,25})>$/)?.[1] ?? (/^\d{15,25}$/.test(raw) ? raw : null);
    const query = raw.toLowerCase().replace(/^@/, '');
    return (
      (id && this.guild?.roles.cache.get(id)) ||
      this.guild?.roles.cache.find((r) => r.name.toLowerCase() === query) ||
      null
    );
  }
}

/** `!warn <user> [reason]` — generated from the slash definition. */
function buildUsage(command, prefix, subcommand = null, group = null) {
  const json = command.json;
  const parts = [`${prefix}${json.name}`];
  let options = json.options || [];

  if (group) {
    parts.push(group);
    options = options.find((o) => o.name === group)?.options || [];
  }
  if (subcommand) {
    parts.push(subcommand);
    options = options.find((o) => o.name === subcommand)?.options || [];
  } else if (options.some((o) => o.type === OptionType.Subcommand)) {
    const names = options
      .filter((o) => o.type === OptionType.Subcommand)
      .map((o) => o.name)
      .join('|');
    parts.push(`<${names}>`);
    options = [];
  }

  for (const opt of options) {
    if (opt.type === OptionType.Subcommand || opt.type === OptionType.SubcommandGroup) continue;
    parts.push(opt.required ? `<${opt.name}>` : `[${opt.name}]`);
  }
  return parts.join(' ');
}

/** Split a message body into tokens, honouring "quoted phrases". */
function tokenize(input) {
  const tokens = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = pattern.exec(input)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

module.exports = { Context, tokenize, buildUsage };
