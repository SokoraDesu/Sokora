import {
  PermissionsBitField,
  type PermissionFlagsBits,
  TextDisplayBuilder,
  type GuildMember,
  type Role,
} from "discord.js";

export function lacksPerm(
  entityPermissions: PermissionsBitField,
  desiredPermissions: PermissionsBitField,
): (keyof typeof PermissionFlagsBits)[] {
  const missing = new PermissionsBitField();

  for (const permission of desiredPermissions)
    if (entityPermissions.has(permission)) continue;
    else missing.add(permission);

  return missing.toArray();
}

export function permCheckFormat(
  permissions: PermissionsBitField,
  permissionLabel: string,
  permissionExplanation: string,
  issues: string[],
): [TextDisplayBuilder, number] {
  const permissionArray = permissions.toArray();
  const permissionString = permissionArray.map(s => `\`${s}\``).join(", ");

  return issues.length === 0
    ? [
        new TextDisplayBuilder().setContent(
          `✅ • Sokora **can** ${permissionLabel}.\n-# Checked for ${permissionString}.`,
        ),
        0,
      ]
    : [
        new TextDisplayBuilder().setContent(
          `❌ • Sokora **can’t** ${permissionLabel}. It **lacks the ${issues.join(", ")}** permission. ${permissionExplanation}.\n-# Checked for ${permissionString}`,
        ),
        1,
      ];
}

export function getRoleError(
  botMember: GuildMember,
  targetMember: GuildMember,
):
  | {
      botHighest: Role;
      targetHighest: Role;
      issues: Role[];
    }
  | undefined {
  if (targetMember.roles.highest.position >= botMember.roles.highest.position) {
    const blockingRoles = targetMember.roles.cache
      .filter(role => role.position >= botMember.roles.highest.position)
      .sort((a, b) => b.position - a.position);

    return {
      botHighest: botMember.roles.highest,
      targetHighest: targetMember.roles.highest,
      issues: blockingRoles.values().toArray(),
    };
  }

  return;
}
