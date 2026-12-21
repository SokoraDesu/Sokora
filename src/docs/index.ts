import { documentCommands } from "./commands";
import { documentSettings } from "./settings";
import { cpSync, readdirSync, rmSync } from "node:fs";

rmSync("out-docs/", {
  recursive: true,
  force: true,
});

const commands = await documentCommands();
const userSettings = documentSettings("user");
const serverSettings = documentSettings("server");

await Bun.file("out-docs/users/settings/user.md").write(userSettings);
await Bun.file("out-docs/users/settings/server.md").write(serverSettings);

for (const command of commands) {
  const subcommandOf = (command as any).options.subcommandOf as string | undefined;
  const commandName = (command as any).options.name as string;

  await Bun.file(
    `out-docs/users/commands/${subcommandOf ? subcommandOf + "/" : ""}${commandName}.md`,
  ).write(command.document());
}

const shouldCopy = confirm(
  [
    "Want to auto-copy generated docs to docsite repo?",
    "For now this assumes that your CWD is Sokora, and that ../Docs/ points to the docsite repo.",
  ].join("\n"),
);

if (shouldCopy) {
  console.log(Bun.color("orange", "ansi") + "Wait a second…");
  await Bun.$`bun ql`
    .text()
    .catch(() => console.error("Non-zero exit from ’bun ql’. Doesn’t matter."));

  cpSync("out-docs/", "../Docs/docs/", {
    recursive: true,
  });
  const mkdocsYml = Bun.file("../Docs/mkdocs.yml");
  const ymlRaw = await mkdocsYml.text();
  const mkdocsYmlContent = Bun.YAML.parse(ymlRaw) as {
    nav: {
      "User guide": Record<string, unknown>[];
    }[];
  };
  const newObject = readdirSync("out-docs/users/commands/", {
    encoding: "utf8",
  }).map(f => {
    if (f.endsWith(".md")) return { [f.replace(".md", "")]: "users/commands/" + f };
    return {
      [f]: readdirSync("out-docs/users/commands/" + f, { encoding: "utf8" })
        .filter(f2 => f2.endsWith(".md"))
        .map(f2 => ({ [f2.replace(".md", "")]: "users/commands/" + f + "/" + f2 })),
    };
  });

  const userGuide = mkdocsYmlContent.nav[1]["User guide"];
  const index = userGuide.findIndex(
    entry => typeof entry === "object" && entry !== null && "Commands" in entry,
  );
  if (index === -1) userGuide.push({ Commands: newObject });
  else userGuide[index] = { Commands: newObject };

  const navYaml = Bun.YAML.stringify({ nav: mkdocsYmlContent.nav }, null, 2).trimEnd();

  const lines = ymlRaw.split("\n");
  const start = lines.findIndex(l => l.startsWith("nav:"));
  if (start === -1) throw new Error("no top-level nav: in mkdocs.yml");
  let end = lines.findIndex((l, index) => index > start && /^\S/.test(l) && l.trim() !== "");
  if (end === -1) end = lines.length;

  const out = [...lines.slice(0, start), ...navYaml.split("\n"), "", ...lines.slice(end)].join(
    "\n",
  );
  await mkdocsYml.write(out);

  console.log(Bun.color("green", "ansi") + "Done!");
}

rmSync("out-docs/", {
  recursive: true,
  force: true,
});
