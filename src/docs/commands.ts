import { CommandBuilder, SubcommandBuilder, SubcommandGroupBuilder } from "utils/builders";

export async function documentCommands(): Promise<
  (CommandBuilder | SubcommandBuilder | SubcommandGroupBuilder)[]
> {
  const instances = [];
  const glob = new Bun.Glob("./src/**/*.ts").scanSync({
    absolute: true,
  });

  for (const file of glob) {
    if (file.endsWith("/docs/index.ts")) continue;
    const moduleExports = (await import(file)) as Record<string, unknown>;

    for (const exportedValue of Object.values(moduleExports)) {
      if (!(
        exportedValue instanceof CommandBuilder ||
        exportedValue instanceof SubcommandBuilder ||
        exportedValue instanceof SubcommandGroupBuilder
      ))
        continue;

      const subcommandName = file.replace(".ts", "").split("/").at(-2);

      if (subcommandName && subcommandName != "commands")
        exportedValue.patchSubcommandness(subcommandName);
      else if (exportedValue instanceof SubcommandBuilder)
        console.warn("No subcommand name here:", file);

      if (exportedValue.getOptions.name === "test") continue;

      instances.push(exportedValue);
    }
  }

  return instances;
}
