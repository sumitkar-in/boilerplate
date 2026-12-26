import { parseMarkdown, type MarkdownInline } from '@boilerplate/contracts';
import { Linking, Text, View, type StyleProp, type TextStyle } from 'react-native';

const inline = (parts: MarkdownInline[]) =>
  parts.map((part, i) => {
    if ('children' in part)
      return (
        <Text key={i} style={part.type === 'bold' ? { fontWeight: '700' } : { fontStyle: 'italic' }}>
          {inline(part.children)}
        </Text>
      );
    if (part.type === 'link')
      return (
        <Text
          key={i}
          accessibilityRole="link"
          style={{ textDecorationLine: 'underline' }}
          onPress={() => void Linking.openURL(part.href)}
        >
          {part.text}
        </Text>
      );
    return (
      <Text key={i} style={part.type === 'code' ? { fontFamily: 'Courier' } : undefined}>
        {part.text}
      </Text>
    );
  });

/** A task description drawn from the same parsing the web uses. */
export function MarkdownText({ source, style }: { source: string; style: StyleProp<TextStyle> }) {
  return (
    <View style={{ gap: 8 }}>
      {parseMarkdown(source).map((block, i) => {
        if (block.type === 'code')
          return (
            <Text key={i} style={[style, { fontFamily: 'Courier' }]}>
              {block.text}
            </Text>
          );
        if (block.type === 'heading')
          return (
            <Text key={i} style={[style, { fontWeight: '700' }]}>
              {inline(block.children)}
            </Text>
          );
        const rows = 'items' in block ? block.items : block.lines;
        return (
          <View key={i}>
            {rows.map((row, j) => (
              <Text key={j} style={style}>
                {block.type === 'bullets' ? '\u2022 ' : block.type === 'numbers' ? `${j + 1}. ` : ''}
                {inline(row)}
              </Text>
            ))}
          </View>
        );
      })}
    </View>
  );
}
