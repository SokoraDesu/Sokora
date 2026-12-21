import {
  InteractionContextType,
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
  SlashCommandSubcommandGroupBuilder,
  type ChatInputCommandInteraction,
  type Client,
} from "discord.js";
import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DEV_IRL_TESTING_ENABLED } from "const";

type RunFunction = (interaction: ChatInputCommandInteraction) => Promise<unknown>;

type NativeBuilders =
  SlashCommandBuilder | SlashCommandSubcommandBuilder | SlashCommandSubcommandGroupBuilder;

interface Command {
  data: NativeBuilders;
  run: RunFunction;
}
type TCommand = Command & { data: SlashCommandBuilder };
type TSubcommand = Command & { data: Exclude<NativeBuilders, SlashCommandBuilder> };
interface TCommandesque {
  run: RunFunction;
  data: NativeBuilders | { build(): NativeBuilders };
}
interface TSubcommandesque {
  run: RunFunction;
  data: NativeBuilders | { build(): NativeBuilders };
}

export const commands: TCommand[] = [];
export const subCommands: TSubcommand[] = [];

const commandsPath = path.join(process.cwd(), "src", "commands");

const NATIVE_BUILDERS = [
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
  SlashCommandSubcommandGroupBuilder,
] as const;

function isNativeBuilder(value: unknown): value is NativeBuilders {
  return NATIVE_BUILDERS.some(Builder => value instanceof Builder);
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
function resolveData<T extends NativeBuilders>(data: unknown, origin: string): T {
  let value: unknown = data;

  if (!isNativeBuilder(value)) {
    const build = (value as { build?: unknown } | null | undefined)?.build;
    if (typeof build === "function") value = build.call(value);
  }

  if (!isNativeBuilder(value)) throw new Error(`${origin}: "data" is not a builder of any kind`);

  return value as T;
}

function pushCommand(command: TCommand | TCommandesque): void {
  commands.push({
    data: resolveData<SlashCommandBuilder>(command.data, "pushCommand"),
    run: command.run,
  });
}

function pushSubCommand(run: RunFunction[], command: TSubcommandesque): void {
  const data = resolveData<TSubcommand["data"]>(command.data, "pushSubCommand");
  run.push(command.run);
  subCommands.push({ data, run: command.run });
}

async function addSubcommandGroups(
  name: string,
  subName: string,
  run: RunFunction[],
  command: SlashCommandBuilder,
): Promise<void> {
  const subCommandGroup = new SlashCommandSubcommandGroupBuilder()
    .setName(subName.toLowerCase()) // No need to remove .ts since it isn't a .ts file
    .setDescription("This subcommand group has no description.");

  const groupFiles = readdirSync(path.join(commandsPath, name, subName), {
    withFileTypes: true,
  });

  for (const subCommandGroupFile of groupFiles) {
    if (!subCommandGroupFile.isFile()) continue; // There cannot be subcommand groups of subcommand groups
    const subCommand = (await import(
      pathToFileURL(path.join(commandsPath, name, subName, subCommandGroupFile.name)).toString()
    )) as TSubcommandesque;

    const data = resolveData<TSubcommand["data"]>(
      subCommand.data,
      path.join(name, subName, subCommandGroupFile.name),
    );
    if (!(data instanceof SlashCommandSubcommandBuilder))
      throw new TypeError(
        `${path.join(name, subName, subCommandGroupFile.name)}: expected a SlashCommandSubcommandBuilder`,
      );

    subCommandGroup.addSubcommand(data);
    pushSubCommand(run, { data, run: subCommand.run });
  }
  command.addSubcommandGroup(subCommandGroup);
}

async function createSubCommand(name: string): Promise<TCommand> {
  const run: RunFunction[] = [];
  const command = new SlashCommandBuilder()
    .setName(name.toLowerCase())
    .setDescription("This command has no description.")
    .setContexts(InteractionContextType.Guild);

  const subNames: string[] = [];
  // Base executable subcommands first, then subcommands groups
  const sortedSubFiles = readdirSync(path.join(commandsPath, name), {
    withFileTypes: true,
  }).toSorted((a, b) => {
    return a.isDirectory() == b.isDirectory()
      ? a.name.localeCompare(b.name)
      : +a.isDirectory() - +b.isDirectory();
  });

  for (const subCommandFile of sortedSubFiles) {
    const subName = subCommandFile.name;
    console.debug("Subcommand", subName);
    if (subCommandFile.isFile()) {
      const subCommand = (await import(
        pathToFileURL(path.join(commandsPath, name, subName)).toString()
      )) as TSubcommandesque;

      const data = resolveData<TSubcommand["data"]>(subCommand.data, path.join(name, subName));
      if (data instanceof SlashCommandSubcommandBuilder) command.addSubcommand(data);
      else if (data instanceof SlashCommandSubcommandGroupBuilder) command.addSubcommandGroup(data);
      else throw new Error(`${path.join(name, subName)}: unexpected builder type`);

      console.debug("Pushing", command.toJSON());
      pushSubCommand(run, { data, run: subCommand.run });
      subNames.push(data.name);
      continue;
    }

    // Subcommand groups
    if (subNames.includes(subName)) {
      console.error(
        `Cannot create subcommand group "${subName.toLowerCase()}" in command group "${name.toLowerCase()}": a base subcommand already exists with that name in that command group`,
      );
      continue;
    }

    await addSubcommandGroups(name, subName, run, command);
  }

  return { data: command, run: run[0] };
}

async function loadCommands(): Promise<Command[]> {
  // Base executable commands first, then commands groups
  const sortedFiles = readdirSync(commandsPath, { withFileTypes: true }).toSorted((a, b) => {
    return a.isDirectory() == b.isDirectory()
      ? a.name.localeCompare(b.name)
      : +a.isDirectory() - +b.isDirectory();
  });

  for (const commandFile of sortedFiles) {
    const name = commandFile.name;
    if (name === "test.ts" && !DEV_IRL_TESTING_ENABLED) {
      console.debug("Skipping IRL test suite.");
      continue;
    }
    if (commandFile.isFile()) {
      console.debug("Working with", name, "cmd");
      pushCommand(
        (await import(pathToFileURL(path.join(commandsPath, name)).toString())) as TCommandesque,
      );
      continue;
    }
    console.debug("Working with", name, "sub cmd");
    if (commands.map(command => command.data.name).includes(name))
      console.error(
        `Cannot create command group "${name.toLowerCase()}": a base command already exists with that name`,
      );
    else pushCommand(await createSubCommand(name));
  }
  console.debug("Pre-loaded commands");
  return commands;
}

export async function removeGuildCommands(client: Client): Promise<void> {
  const guilds = client.guilds.cache;
  for (const guildID of guilds.keys()) await guilds.get(guildID)?.commands.set([]);
}

export async function removeGlobalCommands(client: Client): Promise<void> {
  await client.application?.commands.set([]);
}

export async function registerGuildCommands(client: Client): Promise<void> {
  console.log("Trying to load commands…");
  await loadCommands();
  const guilds = client.guilds.cache;

  for (const guildID of guilds.keys())
    await guilds.get(guildID)?.commands.set(commands.map(command => command.data));

  console.log("Loaded", guilds.size, "guilds");

  console.log("Loaded guild commands");
}

export async function registerGlobalCommands(client: Client): Promise<void> {
  await loadCommands();
  await client.application?.commands.set(commands.map(command => command.data));
}
