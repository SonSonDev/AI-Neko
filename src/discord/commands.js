import { SlashCommandBuilder } from 'discord.js';
import { commandCopy } from '../strings.js';

export const commands = [
  new SlashCommandBuilder()
    .setName(commandCopy.aineko.name)
    .setDescription(commandCopy.aineko.description)
    .addStringOption((option) =>
      option
        .setName(commandCopy.aineko.promptOption.name)
        .setDescription(commandCopy.aineko.promptOption.description)
        .setRequired(true),
    )
    .toJSON(),
];
