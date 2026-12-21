import {
  type PermissionFlagsBits,
  InteractionContextType,
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
  codeBlock,
  PermissionsBitField,
  SlashCommandSubcommandGroupBuilder,
  type ApplicationCommandOptionAllowedChannelTypes,
} from "discord.js";
import { dekominator } from "./kominator";
import { pluralOrNot } from "./pluralOrNot";

interface BaseCommandBuilderOptions {
  name: string;
  description: string;
  explanation?: string;
  examples?: {
    title: string;
    body: string;
    output: string;
    notes?: { admonition: string; content: string }[];
  }[];
  subcommandOf?: string;
}

interface NonSubcommand {
  permission?: keyof typeof PermissionFlagsBits;
  contexts?: InteractionContextType[];
}

type Arguments = Record<
  string,
  | {
      type: "NUMBER" | "BOOL" | "INTEGER" | "USER";
      description: string;
      explanation?: string;
      required?: boolean;
    }
  | {
      type: "TEXT";
      description: string;
      explanation?: string;
      required?: boolean;
      choices?: { name: string; value: string }[];
    }
  | {
      type: "CHANNEL";
      description: string;
      explanation?: string;
      required?: boolean;
      acceptChannelTypes?: ApplicationCommandOptionAllowedChannelTypes[];
    }
>;

type CBOSubcommands = BaseCommandBuilderOptions & {
  subcommands: [SubcommandBuilder, ...SubcommandBuilder[]];
};
type CBOSubcommandOf = BaseCommandBuilderOptions &
  NonSubcommand & {
    subcommandOf: string;
  };
type CBOArguments = BaseCommandBuilderOptions &
  NonSubcommand & {
    arguments?: Arguments;
  };

type CommandBuilderOptions = BaseCommandBuilderOptions &
  (
    | CBOArguments
    | CBOSubcommandOf
    | (CBOArguments & CBOSubcommandOf)
    | (CBOSubcommands & NonSubcommand)
  );

function hasSubcommandArray(options: CommandBuilderOptions): options is CBOSubcommands {
  return Object.hasOwn(options, "subcommands");
}

function hasArguments(options: CommandBuilderOptions): options is CBOArguments {
  return Object.hasOwn(options, "arguments");
}

function setupOption<
  T extends {
    setName: (argument0: string) => T;
    setDescription: (argument0: string) => T;
    setRequired: (isArgument0: boolean) => T;
  },
>(key: string, argument: Arguments[string], option: T): T {
  return option
    .setName(key)
    .setDescription(argument.description)
    .setRequired(argument.required ?? false);
}

function addArguments(
  builder: SlashCommandSubcommandBuilder | SlashCommandBuilder,
  theArguments: Arguments,
): void {
  for (const [key, argument] of Object.entries(theArguments))
    if (argument.type === "TEXT")
      builder.addStringOption(option => {
        const result = setupOption(key, argument, option);
        if (argument.choices) result.setChoices(argument.choices);
        return result;
      });
    else if (argument.type === "NUMBER")
      builder.addNumberOption(option => setupOption(key, argument, option));
    else if (argument.type === "INTEGER")
      builder.addIntegerOption(option => setupOption(key, argument, option));
    else if (argument.type === "CHANNEL")
      builder.addChannelOption(option => {
        const result = setupOption(key, argument, option);
        if (argument.acceptChannelTypes) result.addChannelTypes(argument.acceptChannelTypes);
        return result;
      });
    else if (argument.type === "USER")
      builder.addUserOption(option => setupOption(key, argument, option));
    else if (argument.type === "BOOL")
      builder.addBooleanOption(option => setupOption(key, argument, option));
    else throw new Error("Unknown type");
}

class Documentable {
  protected options: CommandBuilderOptions;

  constructor(options: CommandBuilderOptions) {
    this.options = options;
  }

  get getOptions(): CommandBuilderOptions {
    return this.options;
  }

  public patchSubcommandness(subcommandName: string): void {
    this.options = {
      ...this.options,
      subcommandOf: subcommandName,
    };
  }

  public document(): string {
    const options = this.options as Partial<
      BaseCommandBuilderOptions & CBOArguments & CBOSubcommandOf & CBOSubcommands
    >;

    const commandName = `/${options.subcommandOf ? options.subcommandOf + " " : ""}${options.name}`;

    const array: string[] = [
      `# \`${commandName}\``,
      `> ${options.description}`,
      [
        "!!!note This is built from source",
        "    This reference is built directly from our source code, so it’s always up to date. Do note that the format is a bit messy, we’re still working on improving it.\n",
      ].join("\n"),
    ];

    if (options.permission) array.push(`**Requires \`${options.permission}\` permission**`);
    if (options.contexts != undefined)
      array.push(
        `**Only runs in ${dekominator(
          options.contexts.map(s => InteractionContextType[s]),
          true,
        )} ${pluralOrNot("context", options.contexts.length)}**`,
      );

    if (options.explanation) array.push(options.explanation);

    if (options.arguments) {
      array.push("## Arguments");
      for (const [key, argument] of Object.entries(options.arguments))
        array.push(
          `**${key}**${argument.required ? "." : "?"} (${argument.type}): ${argument.description}`,
        );
    }

    if (options.examples) {
      array.push("## Examples");
      for (const example of options.examples) {
        array.push(`**${example.title}**`, codeBlock(example.body), codeBlock(example.output));

        if (example.notes)
          for (const note of example.notes)
            array.push(`!!!${note.admonition}\n    ${note.content.replaceAll("\n", "\n    ")}\n`);
      }
    }

    if (options.subcommands) {
      array.push("## Subcommands of ${commandName}");
      for (const subcommand of options.subcommands)
        array.push(`**${subcommand.options.name}**`, codeBlock(subcommand.options.description));
    }

    return array.join("\n\n");
  }
}

export class CommandBuilder extends Documentable {
  public build(): SlashCommandBuilder {
    const builder = new SlashCommandBuilder()
      .setName(this.options.name)
      .setDescription(this.options.description);

    if (this.options.permission)
      builder.setDefaultMemberPermissions(PermissionsBitField.Flags[this.options.permission]);

    if (this.options.contexts !== undefined) builder.setContexts(this.options.contexts);

    if (hasSubcommandArray(this.options)) {
      for (const sub of this.options.subcommands) builder.addSubcommand(sub.build());
      return builder;
    }

    if (hasArguments(this.options) && this.options.arguments)
      addArguments(builder, this.options.arguments);

    return builder;
  }
}

export class SubcommandBuilder extends Documentable {
  public build(): SlashCommandSubcommandBuilder {
    if (hasSubcommandArray(this.options)) throw new Error("Cannot nest subcommands");

    const builder = new SlashCommandSubcommandBuilder()
      .setName(this.options.name)
      .setDescription(this.options.description);

    if (hasArguments(this.options) && this.options.arguments)
      addArguments(builder, this.options.arguments);

    return builder;
  }
}

export class SubcommandGroupBuilder extends Documentable {
  public build(): SlashCommandSubcommandGroupBuilder {
    if (!hasSubcommandArray(this.options)) throw new Error("Need subcommand array");

    const builder = new SlashCommandSubcommandGroupBuilder()
      .setName(this.options.name)
      .setDescription(this.options.description);

    for (const subcommand of this.options.subcommands) builder.addSubcommand(subcommand.build());

    return builder;
  }
}
