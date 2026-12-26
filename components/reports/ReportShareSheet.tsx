import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { Image, Download, Share2, X } from 'lucide-react-native';
import { Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface ReportShareSheetProps {
  visible: boolean;
  onClose: () => void;
  onSaveImage: () => void;
  onExportPDF: () => void;
  onShareText: () => void;
  periodLabel: string;
}

export function ReportShareSheet({ visible, onClose, onSaveImage, onExportPDF, onShareText, periodLabel }: ReportShareSheetProps) {
  const { colors, isDark } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={[styles.sheet, { backgroundColor: colors.white }]}>
          <View style={[styles.handle, { backgroundColor: colors.gray[300] }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.gray[900] }]}>Share {periodLabel} Report</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={colors.gray[500]} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={[styles.option, { borderBottomColor: colors.gray[100] }]} onPress={onSaveImage}>
            <View style={[styles.optionIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
              <Image size={22} color={colors.primary[600]} />
            </View>
            <View style={styles.optionText}>
              <Text style={[styles.optionTitle, { color: colors.gray[900] }]}>Save as Image</Text>
              <Text style={[styles.optionSub, { color: colors.gray[500] }]}>High-quality PNG snapshot of this report</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.option, { borderBottomColor: colors.gray[100] }]} onPress={onExportPDF}>
            <View style={[styles.optionIcon, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[50] }]}>
              <Download size={22} color={colors.danger[600]} />
            </View>
            <View style={styles.optionText}>
              <Text style={[styles.optionTitle, { color: colors.gray[900] }]}>Export as PDF</Text>
              <Text style={[styles.optionSub, { color: colors.gray[500] }]}>Professional formatted report document</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.option, { borderBottomColor: colors.gray[100] }]} onPress={onShareText}>
            <View style={[styles.optionIcon, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }]}>
              <Share2 size={22} color={colors.success[600]} />
            </View>
            <View style={styles.optionText}>
              <Text style={[styles.optionTitle, { color: colors.gray[900] }]}>Share Summary Text</Text>
              <Text style={[styles.optionSub, { color: colors.gray[500] }]}>Copy-paste friendly text summary</Text>
            </View>
          </TouchableOpacity>

          <View style={{ height: 24 }} />
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 40,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 20,
  },
  title: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
  },
  closeBtn: { padding: 4 },
  option: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  optionIcon: {
    width: 48, height: 48, borderRadius: 16,
    justifyContent: 'center', alignItems: 'center',
    marginRight: 14,
  },
  optionText: { flex: 1 },
  optionTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  optionSub: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    marginTop: 2,
  },
});
