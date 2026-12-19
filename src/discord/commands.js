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
  new SlashCommandBuilder()
    .setName(commandCopy.synthese.name)
    .setDescription(commandCopy.synthese.description)
    .addStringOption((option) =>
      option
        .setName(commandCopy.synthese.sinceOption.name)
        .setDescription(commandCopy.synthese.sinceOption.description)
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName(commandCopy.synthese.modeOption.name)
        .setDescription(commandCopy.synthese.modeOption.description)
        .addChoices(...commandCopy.synthese.modeOption.choices),
    )
    .toJSON(),
];
